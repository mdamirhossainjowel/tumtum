import type { Redis } from "./redis.ts";
import type { Prefs } from "../shared/protocol.ts";

// Blocks are keyed by device so they outlast a session.
// Redis keys: mm:queue (zset id->joined ms), mm:p:<id> (prefs), mm:r:<id> (active room),
// mm:block:<device> (set), mm:recent:<id> (set), online (zset id->last seen ms)

// The whole selection runs inside one Lua script, so no two servers can claim the same user.
const MATCH = `
local me, now, room, relax, stale = ARGV[1], tonumber(ARGV[2]), ARGV[3], tonumber(ARGV[4]), tonumber(ARGV[5])
local mine = redis.call('ZSCORE', 'mm:queue', me)
if not mine or redis.call('EXISTS', 'mm:r:'..me) == 1 then return nil end
local mp = cjson.decode(redis.call('GET', 'mm:p:'..me))
local myWait = now - tonumber(mine)

local function dist(a, b)
  local dy = (b.lat - a.lat) * 110.57
  local dx = (b.lon - a.lon) * math.cos(math.rad((a.lat + b.lat) / 2)) * 111.32
  return math.sqrt(dx * dx + dy * dy)
end
local function shared(a, b)
  local set, out = {}, {}
  for _, t in ipairs(a.topics) do set[t] = true end
  for _, t in ipairs(b.topics) do if set[t] then out[#out+1] = t end end
  return out
end
-- soft constraints stop applying once the person who set them has waited 'relax' ms
local function accepts(p, other, wait, common)
  if p.nearby and p.lat then
    -- the search area grows the longer this person waits: 5 km, 25 km, 100 km, same country, anywhere
    local stage = math.floor(wait / (relax / 1.5))
    if stage < 3 then
      if not other.lat or dist(p, other) > ({5, 25, 100})[stage + 1] then return false end
    elseif stage == 3 and p.country ~= '' and other.country ~= '' and p.country ~= other.country then
      return false
    end
  end
  if wait < relax and (p.timed or false) ~= (other.timed or false) then return false end
  if wait >= relax then return true end
  if p.learning ~= '' then
    if other.language ~= p.learning or other.learning ~= p.language then return false end
  elseif p.partnerLanguage ~= '' and other.language ~= p.partnerLanguage then return false end
  if p.partnerCountry ~= '' and other.country ~= p.partnerCountry then return false end
  if p.similarOnly and #p.topics > 0 and #common == 0 then return false end
  return true
end

local best, bestScore, bestShared
local ids = redis.call('ZRANGE', 'mm:queue', 0, 499)
for _, id in ipairs(ids) do
  if id ~= me then
    local seen = redis.call('ZSCORE', 'online', id)
    local raw = redis.call('GET', 'mm:p:'..id)
    if not raw or not seen or now - tonumber(seen) > stale then
      redis.call('ZREM', 'mm:queue', id)
    elseif redis.call('EXISTS', 'mm:r:'..id) == 0 then
      local p = cjson.decode(raw)
      local wait = now - tonumber(redis.call('ZSCORE', 'mm:queue', id))
      local common = shared(mp, p)
      local recent = redis.call('SISMEMBER', 'mm:recent:'..me, id) == 1
      local blocked = redis.call('SISMEMBER', 'mm:block:'..mp.device, p.device) == 1
        or redis.call('SISMEMBER', 'mm:block:'..p.device, mp.device) == 1
      if not blocked and accepts(mp, p, myWait, common) and accepts(p, mp, wait, common)
        and (not recent or (myWait >= relax and wait >= relax)) then
        -- priority: language, then shared topics, then country, then time waited
        local score = 0
        if mp.learning ~= '' and p.language == mp.learning and p.learning == mp.language then score = score + 2000 end
        if mp.language == p.language then score = score + 1000 end
        score = score + 100 * math.min(#common, 8)
        if mp.country ~= '' and mp.country == p.country then score = score + 50 end
        if mp.nearby and p.nearby and mp.lat and p.lat then score = score + 5000 - math.min(dist(mp, p), 4999) end
        if mp.mood ~= '' and mp.mood == p.mood then score = score + 300 end
        if p.lowq then score = score - 100 end
        score = score + math.min(wait / 1000, 49)
        if recent then score = score - 5000 end
        if not best or score > bestScore then best, bestScore, bestShared = id, score, common end
      end
    end
  end
end
if not best then return nil end
redis.call('ZREM', 'mm:queue', me, best)
redis.call('SET', 'mm:r:'..me, cjson.encode({room=room, partner=best}), 'EX', 86400)
redis.call('SET', 'mm:r:'..best, cjson.encode({room=room, partner=me}), 'EX', 86400)
return {best, cjson.encode({shared=bestShared})}
`;

const PAIR = `
local a, b, room = ARGV[1], ARGV[2], ARGV[3]
if redis.call('EXISTS', 'mm:r:'..a) == 1 or redis.call('EXISTS', 'mm:r:'..b) == 1 then return 0 end
redis.call('ZREM', 'mm:queue', a, b)
redis.call('SET', 'mm:r:'..a, cjson.encode({room=room, partner=b}), 'EX', 86400)
redis.call('SET', 'mm:r:'..b, cjson.encode({room=room, partner=a}), 'EX', 86400)
return 1
`;

const END = `
local me = ARGV[1]
redis.call('ZREM', 'mm:queue', me)
local raw = redis.call('GET', 'mm:r:'..me)
if not raw then return nil end
local r = cjson.decode(raw)
redis.call('DEL', 'mm:r:'..me, 'mm:r:'..r.partner)
for _, pair in ipairs({{me, r.partner}, {r.partner, me}}) do
  redis.call('SADD', 'mm:recent:'..pair[1], pair[2])
  redis.call('EXPIRE', 'mm:recent:'..pair[1], 1800)
  -- kept so someone can still report or block a partner who has just left
  redis.call('SET', 'mm:last:'..pair[1], cjson.encode({room=r.room, partner=pair[2]}), 'EX', 600)
end
return raw
`;

export interface Room { room: string; partner: string }
export const STALE_MS = 35000;

export class Matcher {
  private redis: Redis;
  private relaxMs: number;
  constructor(redis: Redis, relaxMs: number) { this.redis = redis; this.relaxMs = relaxMs; }

  async setPrefs(id: string, prefs: Prefs & { device: string; lowq?: boolean }) {
    await this.redis.cmd("SET", `mm:p:${id}`, JSON.stringify(prefs), "EX", 7200);
  }
  /** Puts two specific, free users in a room (used for friends). */
  async pair(a: string, b: string, roomId: string) {
    return (await this.redis.eval<number>(PAIR, ["mm:queue"], [a, b, roomId])) === 1;
  }
  async join(id: string, prefs: Prefs & { device: string; lowq?: boolean }) {
    await this.redis.cmd("SET", `mm:p:${id}`, JSON.stringify(prefs), "EX", 7200);
    await this.redis.cmd("ZADD", "mm:queue", "NX", Date.now(), id);
  }
  async tryMatch(id: string, roomId: string) {
    const r = await this.redis.eval<[string, string] | null>(MATCH, ["mm:queue"], [id, Date.now(), roomId, this.relaxMs, STALE_MS]);
    if (!r) return null;
    const shared = JSON.parse(r[1]).shared;
    return { partner: r[0], shared: (Array.isArray(shared) ? shared : []) as string[] };
  }
  /** Leaves the queue and ends any room. Returns the room only to the single caller that ended it. */
  async end(id: string): Promise<Room | null> {
    const raw = await this.redis.eval<string | null>(END, ["mm:queue"], [id]);
    return raw ? JSON.parse(raw) : null;
  }
  async room(id: string): Promise<Room | null> {
    const raw = await this.redis.cmd<string | null>("GET", `mm:r:${id}`);
    return raw ? JSON.parse(raw) : null;
  }
  async lastRoom(id: string): Promise<Room | null> {
    const raw = await this.redis.cmd<string | null>("GET", `mm:last:${id}`);
    return raw ? JSON.parse(raw) : null;
  }
  async prefs(id: string): Promise<(Prefs & { device: string; lowq?: boolean }) | null> {
    const raw = await this.redis.cmd<string | null>("GET", `mm:p:${id}`);
    return raw ? JSON.parse(raw) : null;
  }
  waiting() { return this.redis.cmd<string[]>("ZRANGE", "mm:queue", 0, 199); }
}
