import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { config } from "./config.ts";
import { Db } from "./db.ts";
import { Redis } from "./redis.ts";
import { Matcher, STALE_MS } from "./matching.ts";
import { asksForMoney, suggestsMinor } from "./filters.ts";
import { nightInfo } from "./night.ts";
import { allow, inspect, maskText, ipHash, isRepeat, loadSettings, type Settings } from "./safety.ts";
import { adminRoutes } from "./admin.ts";
import { HttpError, readJson, send, cookies, sha256 } from "./http.ts";
import type { Evidence } from "../shared/protocol.ts";
import { LANGUAGES, REPORT_REASONS, ICEBREAKERS, TOPIC_QUESTIONS, MOODS, REACTIONS, GAMES, POLICY_VERSION, DEFAULT_NAME, MISSIONS, KIND_WORDS, PLAY_KINDS, type PlayState, type ClientEvent, type Prefs, type ServerEvent } from "../shared/protocol.ts";

export interface Ctx { db: Db; redis: Redis; matcher: Matcher; settings: () => Settings; reload: () => Promise<void>;
  suspend: (sessionId: string) => Promise<void> }
interface Session { id: string; nickname: string; avatar_seed: string; ip_hash: string; device_hash: string }

const DIST = path.resolve(import.meta.dirname, "../dist");
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".xml": "application/xml" };

// Same-origin check: the Origin header must equal APP_ORIGIN, or the address the request was sent to
// (browsers set Origin themselves, and a cross-site page cannot make it equal this site's own host).
export function sameOrigin(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return false;
  if (origin === config.origin) return true;
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim();
  const proto = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() || (config.production ? "https" : "http");
  if (host && origin === `${proto}://${host}`) return true;
  console.error(`bad origin: got "${origin}", APP_ORIGIN is "${config.origin}", host "${host}"`);
  return false;
}

export async function createApp() {
  if (config.ipSecret.length < 16) throw new Error("IP_HASH_SECRET must be at least 16 characters");
  const db = new Db(config.databaseUrl);
  const redis = new Redis(config.redisUrl);
  const sub = new Redis(config.redisUrl);
  const matcher = new Matcher(redis, config.relaxMs);
  let settings = await loadSettings(db);
  const sockets = new Map<string, WebSocket>(); // sockets connected to THIS instance
  const leaveTimers = new Map<string, NodeJS.Timeout>();
  const devices = new Map<string, string>(); // session id -> device hash, for sockets on this instance

  // All delivery goes through Redis pub/sub so partners may be on different instances.
  const publish = (to: string, event: ServerEvent) => redis.cmd("PUBLISH", "events", JSON.stringify({ to, event }));
  sub.onMessage = (_c, raw) => {
    const { to, event, kick } = JSON.parse(raw);
    const ws = sockets.get(to);
    if (!ws) return;
    if (kick) ws.close(4003, "suspended");
    else if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(event));
  };
  await sub.subscribe("events");

  const online = () => redis.cmd<number>("ZCOUNT", "online", Date.now() - STALE_MS, "+inf");
  const touch = (id: string) => redis.cmd("ZADD", "online", Date.now(), id);
  const modEvent = async (id: string, kind: string) => {
    await db.query("INSERT INTO moderation_events (session_id, kind) VALUES ($1,$2)", [id, kind]);
    const strikes = await redis.cmd<number>("INCR", `strikes:${id}`);
    await redis.cmd("EXPIRE", `strikes:${id}`, 3600);
    if (strikes >= settings.strikesToSuspend) await suspend(id);
  };

  // ---- simple two-player games, played on the server so neither side can cheat
  type Play = { kind: (typeof PLAY_KINDS)[number]; a: string; b: string; board: string[]; turn: string; picks: Record<string, string>; outcome?: string; secret?: number; history?: { by: string; n: number; hint: "higher" | "lower" | "correct" }[]; rolls?: Record<string, number> };
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const BEATS: Record<string, string> = { rock: "scissors", paper: "rock", scissors: "paper" };
  function playView(g: Play, me: string): PlayState {
    const other = me === g.a ? g.b : g.a;
    const res = (w: string | undefined) => (w ? (w === "draw" ? "draw" : w === me ? "win" : "lose") as "win" | "lose" | "draw" : undefined);
    if (g.kind === "ttt") return { kind: "ttt", board: g.board, mark: me === g.a ? "X" : "O", myTurn: !g.outcome && g.turn === me, outcome: res(g.outcome) };
    if (g.kind === "guess") return { kind: "guess", myTurn: !g.outcome && g.turn === me, history: (g.history ?? []).map((h) => ({ who: h.by === me ? "me" : "them", n: h.n, hint: h.hint })), secret: g.outcome ? g.secret : undefined, outcome: res(g.outcome) };
    return { kind: "rps", picked: !!g.picks[me], theirPicked: !!g.picks[other], mine: g.outcome ? g.picks[me] : undefined, theirs: g.outcome ? g.picks[other] : undefined, outcome: res(g.outcome) };
  }
  async function playPublish(g: Play) {
    await publish(g.a, { type: "play", state: playView(g, g.a) });
    await publish(g.b, { type: "play", state: playView(g, g.b) });
  }
  /** Two moves can arrive at once (rock-paper-scissors), so changes to a game are done one at a time. */
  async function withPlay(room: string, fn: (g: Play | null) => Promise<Play | null | undefined>) {
    for (let i = 0; i < 20; i++) {
      if (await redis.cmd("SET", `playlock:${room}`, 1, "NX", "PX", 2000)) {
        try {
          const raw = await redis.cmd<string | null>("GET", `play:${room}`);
          const next = await fn(raw ? (JSON.parse(raw) as Play) : null);
          if (next) { await redis.cmd("SET", `play:${room}`, JSON.stringify(next), "EX", 3600); await playPublish(next); }
        } finally { await redis.cmd("DEL", `playlock:${room}`); }
        return;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  async function endRoom(id: string, mine: ServerEvent & { type: "ended" } | null, theirs: "partner" | "disconnected" | "moderation" | "timeout" = "partner") {
    const room = await matcher.end(id);
    if (!room) return null;
    await dropPlace(id); await dropPlace(room.partner);
    await redis.cmd("ZREM", "timers", room.room);
    await redis.cmd("DEL", `timer:${room.room}`, `ext:${room.room}`, `fr:${room.room}`, `fr:ask:${room.room}`, `play:${room.room}`);
    await redis.cmd("DEL", `rv:${room.room}`);
    const why = mine?.reason ?? theirs;
    // lets the two people send one preset kind word each, for 10 minutes; only the partner's id, no content
    if (why !== "blocked" && why !== "reported" && why !== "moderation")
      for (const [x, y] of [[id, room.partner], [room.partner, id]]) await redis.cmd("SET", `last:${x}`, y, "EX", 600);
    await db.query("UPDATE rooms SET ended_at = now(), end_reason = $2 WHERE id = $1", [room.room, why]);
    if (mine) await publish(id, mine);
    await publish(room.partner, { type: "ended", reason: theirs });
    return room;
  }

  async function suspend(id: string) {
    const [s] = await db.query<{ ip_hash: string; device_hash: string }>("UPDATE sessions SET suspended_at = now() WHERE id = $1 RETURNING ip_hash, device_hash", [id]);
    if (s) {
      await redis.cmd("SET", `banip:${s.ip_hash}`, 1, "EX", config.sessionHours * 3600);
      await redis.cmd("SET", `bandev:${s.device_hash}`, 1, "EX", config.sessionHours * 3600);
    }
    await endRoom(id, null, "moderation");
    await redis.cmd("PUBLISH", "events", JSON.stringify({ to: id, kick: true }));
  }

  /** The name other people see. It is an optional pseudonym held only with the temporary match preferences. */
  async function nameOf(id: string) { return (await matcher.prefs(id))?.nickname || DEFAULT_NAME; }
  /** "City, Country" guessed from the hosting platform's connection headers; "" when unknown. Never stored. */
  function placeOf(req: http.IncomingMessage): string {
    const h = (k: string) => { const v = req.headers[k]; return String(Array.isArray(v) ? v[0] : v ?? ""); };
    let city = h("x-vercel-ip-city") || h("cf-ipcity");
    try { city = decodeURIComponent(city); } catch {}
    city = city.replace(/[\p{C}<>]/gu, "").trim().slice(0, 40);
    const code = (h("x-vercel-ip-country") || h("cf-ipcountry")).trim().toUpperCase();
    let country = "";
    if (/^[A-Z]{2}$/.test(code)) { try { country = new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? ""; } catch {} }
    if (country === code) country = "";
    return [city, country].filter(Boolean).join(", ");
  }
  async function dropPlace(id: string) {
    const p = await matcher.prefs(id);
    if (!p?.place) return;
    delete p.place;
    await matcher.setPrefs(id, p);
  }
  async function peerOf(id: string) {
    const [p] = await db.query<Session>("SELECT nickname, avatar_seed FROM sessions WHERE id = $1", [id]);
    const prefs = await matcher.prefs(id);
    return p && { nickname: prefs?.nickname || DEFAULT_NAME, avatarSeed: p.avatar_seed, language: prefs?.language ?? "en", learning: prefs?.learning ?? "", mood: prefs?.mood ?? "", ...(prefs?.place ? { place: prefs.place } : {}) };
  }

  /** The coarse position is only needed while searching: remove it once it has done its job. */
  async function dropLocation(id: string) {
    const p = await matcher.prefs(id);
    if (!p || (p.lat === undefined && p.lon === undefined)) return;
    delete p.lat; delete p.lon;
    await matcher.setPrefs(id, p);
  }

  function pickQuestion(topics: string[]) {
    const usable = topics.filter((t) => Object.hasOwn(TOPIC_QUESTIONS, t));
    const topic = usable.length ? usable[crypto.randomInt(usable.length)] : "General Chat";
    return { topic, index: crypto.randomInt(TOPIC_QUESTIONS[topic].length) };
  }

  async function announce(roomId: string, a: string, b: string, shared: string[]) {
    try {
      await db.query(`WITH r AS (INSERT INTO rooms (id) VALUES ($1) RETURNING id)
        INSERT INTO participants (room_id, session_id) SELECT r.id, s FROM r, unnest(ARRAY[$2,$3]::uuid[]) s`, [roomId, a, b]);
      const [pa, pb] = [await matcher.prefs(a), await matcher.prefs(b)];
      let endsAt: number | undefined;
      if (pa?.timed && pb?.timed) {
        endsAt = Date.now() + config.timedMs;
        await redis.cmd("SET", `timer:${roomId}`, JSON.stringify({ a, b, state: "run" }), "EX", 3600);
        await redis.cmd("ZADD", "timers", endsAt, roomId);
      }
      // a conversation starter from a topic they share (or from either person's topics), so they have something to talk about
      const mission = crypto.randomInt(MISSIONS.length);
      const opener = pickQuestion(shared.length ? shared : [...new Set([...(pa?.topics ?? []), ...(pb?.topics ?? [])])]);
      for (const [to, other] of [[a, b], [b, a]])
        await publish(to, { type: "matched", roomId, shared, endsAt, opener, mission, peer: (await peerOf(other))! });
      await dropLocation(a); await dropLocation(b);
    } catch (e) {
      await endRoom(a, { type: "ended", reason: "disconnected" }, "disconnected"); // don't strand a half-made room
      throw e;
    }
  }

  async function match(id: string) {
    const roomId = crypto.randomUUID();
    const result = await matcher.tryMatch(id, roomId);
    if (result) await announce(roomId, id, result.partner, result.shared);
  }

  /** Speed chats: when time is up both people choose to continue or end. */
  async function sweepTimers() {
    const due = await redis.cmd<string[]>("ZRANGEBYSCORE", "timers", "-inf", Date.now(), "LIMIT", 0, 20);
    for (const roomId of due) {
      if (!(await redis.cmd<number>("ZREM", "timers", roomId))) continue; // another instance took it
      const raw = await redis.cmd<string | null>("GET", `timer:${roomId}`);
      if (!raw) continue;
      const t = JSON.parse(raw) as { a: string; b: string; state: "run" | "ask" };
      if ((await matcher.room(t.a))?.room !== roomId) { await redis.cmd("DEL", `timer:${roomId}`, `ext:${roomId}`); continue; }
      if (t.state === "run") {
        const until = Date.now() + config.timedAskMs;
        await redis.cmd("SET", `timer:${roomId}`, JSON.stringify({ ...t, state: "ask" }), "EX", 3600);
        await redis.cmd("ZADD", "timers", until, roomId);
        await publish(t.a, { type: "time_up", until }); await publish(t.b, { type: "time_up", until });
      } else await endRoom(t.a, { type: "ended", reason: "timeout" }, "timeout");
    }
  }

  const cleanPrefs = (p: any): Prefs => {
    const night = nightInfo();
    const lang = (v: unknown) => (typeof v === "string" && Object.hasOwn(LANGUAGES, v) ? v : "");
    const country = (v: unknown) => (typeof v === "string" && /^[A-Z]{2}$/.test(v) ? v : "");
    const name = String(p?.nickname ?? "").replace(/[\p{C}<>]/gu, "").trim().slice(0, 24);
    return {
      nickname: name && !inspect(name, settings) ? name : "",
      language: lang(p?.language) || "en", partnerLanguage: lang(p?.partnerLanguage),
      country: country(p?.country), partnerCountry: country(p?.partnerCountry),
      topics: Array.isArray(p?.topics) ? [...new Set<string>(p.topics)].filter((t) => settings.topics.includes(t) || (night?.active && t === night.topic)).slice(0, 12) : [],
      similarOnly: p?.similarOnly === true, showPlace: p?.showPlace === true,
      mood: (MOODS as readonly string[]).includes(p?.mood) ? p.mood : "", timed: p?.timed === true,
      learning: lang(p?.learning) === lang(p?.language) ? "" : lang(p?.learning),
      ...(p?.nearby === true && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180
        // rounded to about 2 km, so exact positions are never stored
        ? { nearby: true, lat: Math.round(p.lat / 0.02) * 0.02, lon: Math.round(p.lon / 0.02) * 0.02 } : { nearby: false }),
    };
  };

  const BLOCK_SECONDS = 30 * 86400;
  const FRIEND_TTL = 30 * 86400;

  async function friendsRaw(device: string) {
    const flat = (await redis.cmd<string[] | null>("HGETALL", `friends:${device}`)) ?? [];
    const out: { code: string; name: string; device: string; at: number }[] = [];
    for (let i = 0; i < flat.length; i += 2) {
      try { const f = JSON.parse(flat[i + 1]); out.push({ code: flat[i], name: String(f.name), device: String(f.device), at: Number(f.at) || 0 }); } catch {}
    }
    return out;
  }
  async function friendList(device: string) {
    const raw = await friendsRaw(device);
    if (raw.length) await redis.cmd("EXPIRE", `friends:${device}`, FRIEND_TTL);
    return Promise.all(raw.map(async (f) => ({ code: f.code, name: f.name, since: f.at, online: (await redis.cmd<number>("EXISTS", `dev:${f.device}`)) === 1 })));
  }
  async function unfriend(a: string, b: string) {
    for (const [x, y] of [[a, b], [b, a]]) for (const f of await friendsRaw(x)) if (f.device === y) await redis.cmd("HDEL", `friends:${x}`, f.code);
  }
  /** Removes everything keyed to a device except reports and moderation records, which have their own retention. */
  async function wipeDevice(device: string) {
    for (const f of await friendsRaw(device)) await redis.cmd("HDEL", `friends:${f.device}`, f.code);
    await redis.cmd("DEL", `friends:${device}`, `rep:${device}`, `dev:${device}`, `mm:block:${device}`);
  }
  /** Only a mostly-negative record over at least 5 ratings (30 days) lowers priority slightly; it never excludes anyone. */
  async function lowQuality(device: string) {
    const flat = (await redis.cmd<string[] | null>("HGETALL", `rep:${device}`)) ?? [];
    const c: Record<string, number> = {};
    for (let i = 0; i < flat.length; i += 2) c[flat[i]] = Number(flat[i + 1]);
    const total = (c.up ?? 0) + (c.down ?? 0);
    return total >= 5 && (c.down ?? 0) / total >= 0.6;
  }

  async function blockPartner(me: Session, partnerId: string) {
    const [p] = await db.query<Session>("SELECT device_hash FROM sessions WHERE id = $1", [partnerId]);
    if (!p) return;
    await redis.cmd("SADD", `mm:block:${me.device_hash}`, p.device_hash);
    await redis.cmd("EXPIRE", `mm:block:${me.device_hash}`, BLOCK_SECONDS);
    await unfriend(me.device_hash, p.device_hash);
  }
  /** Evidence is stored only when the reporter explicitly chose messages and confirmed (see the report event). */
  async function fileReport(room: string, reporter: string, reported: string, reason: string, details: string, evidence?: Evidence[]) {
    const [r] = await db.query<{ id: number }>(`INSERT INTO reports (room_id, reporter_id, reported_id, reported_ip_hash, reason, details)
      SELECT $1,$2,$3, ip_hash, $4,$5 FROM sessions WHERE id = $3::uuid RETURNING id`, [room, reporter, reported, reason, details]);
    if (r && evidence?.length) await db.query("INSERT INTO report_evidence (report_id, content) VALUES ($1,$2)", [r.id, evidence]);
  }

  async function onEvent(me: Session, e: ClientEvent, placeHere = "") {
    const id = me.id;
    const error = (code: string, message: string, clientId?: string) => publish(id, { type: "error", code, message, clientId });

    if (e.type === "ping") return void (await touch(id));
    if (e.type === "find") {
      if (!(await allow(redis, `find:${id}`, settings.findsPerMinute, 60))) return void error("slow_down", "You're skipping very fast. Wait a moment and try again.");
      const prefs = { ...cleanPrefs(e.prefs), ...(e.prefs?.showPlace === true && placeHere ? { place: placeHere } : {}) };
      // limits repeated searches from changing positions, which could be used to locate people
      if (prefs.nearby && !(await allow(redis, `nearby:${id}`, 10, 3600))) return void error("slow_down", "You've searched near you too many times. Try again later.");
      await endRoom(id, null);
      await touch(id);
      await publish(id, { type: "searching" }); // before joining, so it can't arrive after "matched"
      await matcher.join(id, { ...prefs, device: me.device_hash, lowq: await lowQuality(me.device_hash) });
      return match(id);
    }
    if (e.type === "leave") {
      await dropLocation(id);
      if (!(await endRoom(id, { type: "ended", reason: "you" }))) await publish(id, { type: "ended", reason: "you" });
      return;
    }
    if (e.type === "friends") return void (await publish(id, { type: "friends", list: await friendList(me.device_hash) }));
    if (e.type === "friend_remove") {
      const code = String(e.code ?? "").slice(0, 64);
      const raw = await redis.cmd<string | null>("HGET", `friends:${me.device_hash}`, code);
      if (raw) {
        await redis.cmd("HDEL", `friends:${me.device_hash}`, code);
        await redis.cmd("HDEL", `friends:${JSON.parse(raw).device}`, code);
      }
      return void (await publish(id, { type: "friends", list: await friendList(me.device_hash) }));
    }
    if (e.type === "friend_invite") {
      if (!(await allow(redis, `finv:${id}`, 10, 3600))) return void error("slow_down", "Too many attempts. Try again later.");
      const code = String(e.code ?? "").slice(0, 64);
      const raw = await redis.cmd<string | null>("HGET", `friends:${me.device_hash}`, code);
      if (!raw) return void error("invalid", "Friend not found.");
      if (await matcher.room(id)) return void error("invalid", "Finish this chat first.");
      const theirId = await redis.cmd<string | null>("GET", `dev:${JSON.parse(raw).device}`);
      if (!theirId || (await matcher.room(theirId))) return void (await publish(id, { type: "friend_unavailable" }));
      if (e.prefs) await matcher.setPrefs(id, { ...cleanPrefs(e.prefs), ...(e.prefs?.showPlace === true && placeHere ? { place: placeHere } : {}), device: me.device_hash });
      await redis.cmd("SET", `inv:${theirId}`, JSON.stringify({ code, from: id }), "EX", 60);
      await publish(theirId, { type: "friend_invited", code, name: await nameOf(id) });
      return void (await publish(id, { type: "friend_pending" }));
    }
    if (e.type === "friend_reply") {
      const raw = await redis.cmd<string | null>("GET", `inv:${id}`);
      if (!raw) return void error("invalid", "That invitation has expired.");
      const inv = JSON.parse(raw) as { code: string; from: string };
      if (inv.code !== e.code || (await redis.cmd<number>("HEXISTS", `friends:${me.device_hash}`, inv.code)) === 0) return void error("invalid", "Friend not found.");
      await redis.cmd("DEL", `inv:${id}`);
      if (e.accept !== true) return void (await publish(inv.from, { type: "friend_declined" }));
      if (e.prefs) await matcher.setPrefs(id, { ...cleanPrefs(e.prefs), ...(e.prefs?.showPlace === true && placeHere ? { place: placeHere } : {}), device: me.device_hash });
      const roomId = crypto.randomUUID();
      if (!(await matcher.pair(inv.from, id, roomId))) return void (await publish(id, { type: "friend_unavailable" }));
      return announce(roomId, inv.from, id, []);
    }
    if (e.type === "rate") {
      const last = await matcher.lastRoom(id);
      if (!last) return void error("no_room", "That conversation has ended.");
      if (!(await redis.cmd("SET", `rated:${last.room}:${id}`, 1, "NX", "EX", 3600))) return void error("invalid", "You already rated this chat.");
      const [p] = await db.query<{ device_hash: string }>("SELECT device_hash FROM sessions WHERE id = $1", [last.partner]);
      // one rating per partner per day, so ratings can't be used to push someone up or down repeatedly
      if (p && p.device_hash !== me.device_hash && (await redis.cmd("SET", `ratepair:${me.device_hash}:${p.device_hash}`, 1, "NX", "EX", 86400))) {
        await redis.cmd("HINCRBY", `rep:${p.device_hash}`, e.up === true ? "up" : "down", 1);
        await redis.cmd("EXPIRE", `rep:${p.device_hash}`, 30 * 86400);
      }
      return void (await publish(id, { type: "rated" }));
    }

    if (e.type === "kind") {
      const word = Number.isInteger(e.index) ? KIND_WORDS[e.index] : undefined;
      if (!word) return void error("invalid", "Choose one of the kind words.");
      const to = await redis.cmd<string | null>("GET", `last:${id}`);
      if (!to) return void error("expired", "That chat ended too long ago to send a kind word.");
      if (!(await redis.cmd("SET", `kind:${id}`, 1, "NX", "EX", 600))) return; // one per ended chat
      await publish(to, { type: "kind", index: e.index });
      return void (await publish(id, { type: "kind_sent" }));
    }

    const current = await matcher.room(id);
    const room = current ?? (e.type === "block" || e.type === "report" ? await matcher.lastRoom(id) : null);
    if (!room) return void error("no_room", "That conversation has ended.");

    if (e.type === "typing") return void (await publish(room.partner, { type: "typing", active: e.active === true }));

    if (e.type === "react") {
      if (!(REACTIONS as readonly string[]).includes(e.emoji) || !(await allow(redis, `react:${id}`, 20, 10))) return;
      const messageId = String(e.messageId ?? "").slice(0, 40);
      await publish(id, { type: "reaction", messageId, emoji: e.emoji, by: "me" });
      await publish(room.partner, { type: "reaction", messageId, emoji: e.emoji, by: "them" });
      return;
    }
    if (e.type === "game") {
      const list = Object.hasOwn(GAMES, e.kind) ? GAMES[e.kind] : null;
      if (!list || !(await allow(redis, `game:${id}`, 5, 60))) return;
      const event: ServerEvent = { type: "game", kind: e.kind, index: crypto.randomInt(list.length) };
      await publish(id, event); await publish(room.partner, event);
      return;
    }
    if (e.type === "extend") {
      const raw = await redis.cmd<string | null>("GET", `timer:${room.room}`);
      if (!raw || JSON.parse(raw).state !== "ask") return;
      const n = await redis.eval<number>("redis.call('SADD', KEYS[1], ARGV[1]) redis.call('EXPIRE', KEYS[1], 300) return redis.call('SCARD', KEYS[1])", [`ext:${room.room}`], [id]);
      if (n >= 2) {
        await redis.cmd("ZREM", "timers", room.room);
        await redis.cmd("DEL", `timer:${room.room}`, `ext:${room.room}`);
        await publish(id, { type: "extended" }); await publish(room.partner, { type: "extended" });
      }
      return;
    }
    if (e.type === "play_start") {
      if (!(PLAY_KINDS as readonly string[]).includes(e.kind) || !(await allow(redis, `play:${id}`, 10, 60))) return;
      const kind = e.kind;
      await withPlay(room.room, async (g) => {
        if (g && !g.outcome) return null; // finish the current game first
        return { kind, a: id, b: room.partner, board: Array(9).fill(""), turn: id, picks: {}, secret: crypto.randomInt(1, 51), history: [], rolls: {} };
      });
      return;
    }
    if (e.type === "play_stop") { await redis.cmd("DEL", `play:${room.room}`); await publish(id, { type: "play", state: null }); await publish(room.partner, { type: "play", state: null }); return; }
    if (e.type === "play_move") {
      if (!(await allow(redis, `move:${id}`, 30, 10))) return;
      await withPlay(room.room, async (g) => {
        if (!g || g.outcome) return null;
        if (g.kind === "ttt") {
          const i = Number(e.move);
          if (g.turn !== id || !Number.isInteger(i) || i < 0 || i > 8 || g.board[i]) return null;
          g.board[i] = id === g.a ? "X" : "O";
          const win = LINES.some((l) => l.every((k) => g.board[k] === g.board[i]));
          if (win) g.outcome = id; else if (g.board.every(Boolean)) g.outcome = "draw"; else g.turn = id === g.a ? g.b : g.a;
          return g;
        }
        if (g.kind === "guess") {
          const n = Number(e.move);
          if (g.turn !== id || !Number.isInteger(n) || n < 1 || n > 50) return null;
          const hint = n === g.secret ? "correct" : n < g.secret! ? "higher" : "lower";
          (g.history ??= []).push({ by: id, n, hint });
          if (hint === "correct") g.outcome = id; else g.turn = id === g.a ? g.b : g.a;
          return g;
        }
        const pick = String(e.move);
        if (!Object.hasOwn(BEATS, pick) || g.picks[id]) return null;
        g.picks[id] = pick;
        if (g.picks[g.a] && g.picks[g.b]) {
          const [x, y] = [g.picks[g.a], g.picks[g.b]];
          g.outcome = x === y ? "draw" : BEATS[x] === y ? g.a : g.b;
        }
        return g;
      });
      return;
    }
    if (e.type === "friend_add") {
      const n = await redis.eval<number>("redis.call('SADD', KEYS[1], ARGV[1]) redis.call('EXPIRE', KEYS[1], 3600) return redis.call('SCARD', KEYS[1])", [`fr:${room.room}`], [id]);
      if (n < 2) {
        await publish(id, { type: "friend_pending" });
        // tell the other person once, so they can choose to accept
        if (await redis.cmd("SET", `fr:ask:${room.room}`, 1, "NX", "EX", 3600)) await publish(room.partner, { type: "friend_request", name: await nameOf(id) });
        return;
      }
      if (!(await redis.cmd("SET", `fr:done:${room.room}`, 1, "NX", "EX", 3600))) return;
      const [p0] = await db.query<Session>("SELECT device_hash FROM sessions WHERE id = $1", [room.partner]);
      const p = p0 && { ...p0, nickname: await nameOf(room.partner) };
      const myName = await nameOf(id);
      if (!p || p.device_hash === me.device_hash) return;
      const blocked = (await redis.cmd<number>("SISMEMBER", `mm:block:${me.device_hash}`, p.device_hash)) + (await redis.cmd<number>("SISMEMBER", `mm:block:${p.device_hash}`, me.device_hash));
      if (blocked) return;
      const mine = await friendsRaw(me.device_hash);
      if (mine.some((f) => f.device === p.device_hash)) return void (await publish(id, { type: "friend_saved", name: p.nickname }));
      if (mine.length >= 20 || (await redis.cmd<number>("HLEN", `friends:${p.device_hash}`)) >= 20) {
        await publish(id, { type: "error", code: "full", message: "A friends list is full." });
        return void (await publish(room.partner, { type: "error", code: "full", message: "A friends list is full." }));
      }
      const code = crypto.randomBytes(16).toString("hex");
      for (const [owner, other, name] of [[me.device_hash, p.device_hash, p.nickname], [p.device_hash, me.device_hash, myName]]) {
        await redis.cmd("HSET", `friends:${owner}`, code, JSON.stringify({ name, device: other, at: Date.now() }));
        await redis.cmd("EXPIRE", `friends:${owner}`, FRIEND_TTL);
      }
      await publish(id, { type: "friend_saved", name: p.nickname }); await publish(room.partner, { type: "friend_saved", name: myName });
      await publish(id, { type: "friends", list: await friendList(me.device_hash) });
      await publish(room.partner, { type: "friends", list: await friendList(p.device_hash) });
      return;
    }

    if (e.type === "message") {
      const clientId = String(e.clientId ?? "").slice(0, 40);
      const text = typeof e.text === "string" ? e.text.trim() : "";
      if (!text || text.length > 1000) return void error("invalid", "Messages must be 1 to 1000 characters.", clientId);
      if (!(await allow(redis, `msg:${id}`, settings.messagesPer10s, 10))) {
        await modEvent(id, "rate_limit");
        return void error("slow_down", "You're sending messages too quickly.", clientId);
      }
      // abusive words, links and phone numbers are not blocked: they become *** for both people, so nobody sees them
      const flagged = inspect(text, settings);
      const problem = flagged?.code === "spam" ? flagged : ((await isRepeat(redis, id, text)) ? { code: "repeat", message: "Don't repeat the same message." } : null);
      if (problem) { await modEvent(id, problem.code); return void error(problem.code, problem.message, clientId); }
      if (flagged) await modEvent(id, flagged.code);
      const shown = flagged ? maskText(text, settings) : text;
      if (suggestsMinor(text)) {
        // not delivered; the chat ends and a person reviews it
        // no message text is kept: moderators see only that the automatic check fired
        await fileReport(room.room, room.partner, id, "underage", "Automatic: a message suggested the sender is under 18");
        await modEvent(id, "age_signal");
        return void (await endRoom(id, { type: "ended", reason: "moderation" }, "moderation"));
      }
      const msgId = crypto.randomUUID();
      const at = Date.now();
      await publish(id, { type: "message", id: msgId, text: shown, at, mine: true, clientId });
      await redis.cmd("INCR", "stats:messages");
      if (asksForMoney(text)) {
        await publish(room.partner, { type: "safety_note", note: "money" });
        await db.query("INSERT INTO moderation_events (session_id, kind) VALUES ($1,$2)", [id, "money_request"]);
      }
      await publish(room.partner, { type: "message", id: msgId, text: shown, at, mine: false });
      return;
    }

    if (e.type === "icebreaker") {
      if (!(await allow(redis, `ice:${id}`, 5, 60))) return void error("slow_down", "You're sending messages too quickly.");
      const [pa, pb] = [await matcher.prefs(id), await matcher.prefs(room.partner)];
      const mine = pa?.topics ?? [], theirs = pb?.topics ?? [];
      const common = mine.filter((t) => theirs.includes(t));
      const event: ServerEvent = { type: "icebreaker", ...pickQuestion(common.length ? common : [...mine, ...theirs]) };
      await publish(id, event);
      await publish(room.partner, event);
      return;
    }
    if (e.type === "correction") {
      const text = typeof e.text === "string" ? e.text.trim() : "";
      const messageId = String(e.messageId ?? "").slice(0, 40);
      if (!text || text.length > 1000) return void error("invalid", "Messages must be 1 to 1000 characters.");
      if (!(await allow(redis, `msg:${id}`, settings.messagesPer10s, 10))) return void error("slow_down", "You're sending messages too quickly.");
      const problem = inspect(text, settings);
      if (problem || suggestsMinor(text)) {
        await modEvent(id, problem?.code ?? "age_signal");
        return void error("blocked", problem?.message ?? "That message breaks the community guidelines.");
      }
      await publish(id, { type: "correction", messageId, text });
      await publish(room.partner, { type: "correction", messageId, text });
      return;
    }

    if (e.type === "mission") {
      if (!current || !(await allow(redis, `mis:${id}`, 5, 60))) return void error("slow_down", "You're sending messages too quickly.");
      const event: ServerEvent = { type: "mission", index: crypto.randomInt(MISSIONS.length) };
      await publish(id, event);
      await publish(room.partner, event);
      return;
    }
    if (e.type === "reveal_ask" || e.type === "reveal_reply") {
      if (!current || !(await allow(redis, `rv:${id}`, 6, 300))) return void error("slow_down", "You're sending messages too quickly.");
      const key = `rv:${room.room}`, st = await redis.cmd<string | null>("GET", key);
      const share = async (to: string, whose: string) => {
        const p = await matcher.prefs(whose);
        await publish(to, { type: "revealed", country: p?.country ?? "", topics: (p?.topics ?? []).slice(0, 12) });
      };
      const both = async () => { await redis.cmd("SET", key, "done", "EX", 3600); await share(id, room.partner); await share(room.partner, id); };
      if (st === "done") return;
      if (e.type === "reveal_ask") {
        if (st && st !== id) return void (await both()); // they asked at the same time: that counts as agreeing
        await redis.cmd("SET", key, id, "EX", 3600);
        await publish(id, { type: "reveal_pending" });
        return void (await publish(room.partner, { type: "reveal_asked" }));
      }
      if (!st || st === id) return;
      if (e.accept === true) return void (await both());
      await redis.cmd("DEL", key);
      return void (await publish(st, { type: "reveal_declined" }));
    }
    if (e.type === "block" || e.type === "report") await redis.cmd("DEL", `last:${id}`, `last:${room.partner}`);
    if (e.type === "block") {
      await blockPartner(me, room.partner);
      await db.query("INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [id, room.partner]);
      if (current) await endRoom(id, { type: "ended", reason: "blocked" });
      else await publish(id, { type: "ended", reason: "blocked" });
      return;
    }
    if (e.type === "report") {
      if (!REPORT_REASONS.includes(e.reason)) return void error("invalid", "Choose a reason.");
      if (!(await allow(redis, `report:${id}`, 5, 3600))) return void error("slow_down", "Report limit reached. Try again later.");
      // Evidence is only kept if the reporter selected messages and explicitly confirmed; nothing is recorded silently.
      const evidence: Evidence[] | undefined = e.consent === true && Array.isArray(e.evidence)
        ? e.evidence.slice(0, 20).filter((m) => m && (m.from === "reporter" || m.from === "reported") && typeof m.text === "string" && m.text.trim())
            .map((m) => ({ from: m.from, text: m.text.slice(0, 1000), at: Number(m.at) || Date.now() })) : undefined;
      await fileReport(room.room, id, room.partner, e.reason, String(e.details ?? "").slice(0, 500), evidence);
      await blockPartner(me, room.partner); // reporting also blocks
      await publish(id, { type: "report_received" });
      if (current) await endRoom(id, { type: "ended", reason: "reported" });
    }
  }

  async function sessionFrom(req: http.IncomingMessage): Promise<Session | null> {
    const token = cookies(req).sc_session;
    if (!token) return null;
    const [s] = await db.query<Session>(
      "SELECT id, nickname, avatar_seed, ip_hash, device_hash FROM sessions WHERE token_hash = $1 AND expires_at > now() AND suspended_at IS NULL", [sha256(token)]);
    return s ?? null;
  }

  const clientIp = (req: http.IncomingMessage) =>
    (config.trustProxy && String(req.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim()) || req.socket.remoteAddress || "";

  const ctx: Ctx = { db, redis, matcher, settings: () => settings, reload: async () => { settings = await loadSettings(db); }, suspend };
  const admin = adminRoutes(ctx);

  async function route(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) throw new HttpError(403, "Bad origin");

    if (url.pathname === "/api/config") return send(res, 200, { topics: settings.topics, online: await online(), helpLines: settings.helpLines, policyVersion: POLICY_VERSION, night: nightInfo() });
    if (url.pathname === "/api/health") {
      await db.query("SELECT 1"); await redis.cmd("PING");
      return send(res, 200, { ok: true });
    }
    const device = cookies(req).sc_device;
    const deviceHash = device ? sha256(device) : "";
    const flags = `HttpOnly; SameSite=Strict; Path=/${config.production ? "; Secure" : ""}`;
    if (url.pathname === "/api/installed" && req.method === "POST") {
      // one anonymous +1 per install; nothing about the person is recorded
      if (await allow(redis, `inst:${ipHash(clientIp(req))}`, 5, 86400))
        await db.query("INSERT INTO counters (name, value) VALUES ('app_installs', 1) ON CONFLICT (name) DO UPDATE SET value = counters.value + 1");
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/privacy-request" && req.method === "POST") {
      const b = await readJson(req);
      const kind = ["access", "deletion", "other"].includes(b.kind) ? b.kind : "other";
      const message = String(b.message ?? "").trim().slice(0, 2000);
      const email = String(b.email ?? "").trim().slice(0, 200);
      if (!message) throw new HttpError(400, "Please describe your request.");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "That email address doesn't look right.");
      if (!(await allow(redis, `privreq:${ipHash(clientIp(req))}`, 3, 86400))) throw new HttpError(429, "Too many requests today.");
      await db.query("INSERT INTO privacy_requests (kind, contact_email, message) VALUES ($1,$2,$3)", [kind, email || null, message]);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/appeal" && req.method === "POST") {
      const message = String((await readJson(req)).message ?? "").trim().slice(0, 1000);
      if (!message) throw new HttpError(400, "Think this was a mistake? Tell us why.");
      if (!(await allow(redis, `appeal:${ipHash(clientIp(req))}`, 5, 86400))) throw new HttpError(429, "Too many attempts.");
      const [s] = await db.query<Session>(
        "SELECT id, ip_hash, device_hash FROM sessions WHERE device_hash = $1 AND suspended_at IS NOT NULL ORDER BY suspended_at DESC LIMIT 1", [deviceHash]);
      if (!s) throw new HttpError(404, "No suspension found.");
      const added = await db.query(`INSERT INTO appeals (session_id, device_hash, ip_hash, message) VALUES ($1,$2,$3,$4)
        ON CONFLICT DO NOTHING RETURNING id`, [s.id, s.device_hash, s.ip_hash, message]);
      if (!added.length) throw new HttpError(409, "You already have an appeal waiting.");
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/session") {
      if (req.method === "GET") {
        const s = await sessionFrom(req);
        const suspended = !s && !!deviceHash && !!(await redis.cmd("EXISTS", `bandev:${deviceHash}`));
        return send(res, 200, { session: s && { nickname: s.nickname, avatarSeed: s.avatar_seed }, suspended });
      }
      const existing = await sessionFrom(req);
      if (req.method === "DELETE") {
        if (existing) {
          await endRoom(existing.id, null);
          await db.query("DELETE FROM sessions WHERE id = $1", [existing.id]);
          await redis.cmd("DEL", `mm:p:${existing.id}`, `mm:recent:${existing.id}`);
          await redis.cmd("ZREM", "online", existing.id);
        }
        // "Delete my data": also clears friends, ratings, blocks and the device cookie (unless the device is suspended)
        let clearDevice = false;
        if (url.searchParams.get("all") === "1" && deviceHash) {
          await wipeDevice(deviceHash);
          clearDevice = !(await redis.cmd("EXISTS", `bandev:${deviceHash}`));
        }
        return send(res, 200, { ok: true }, { "set-cookie": [`sc_session=; Max-Age=0; ${flags}`, ...(clearDevice ? [`sc_device=; Max-Age=0; ${flags}`] : [])] });
      }
      if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
      const body = await readJson(req);
      if (body.adult !== true) throw new HttpError(400, "You must confirm you are 18 or older.");
      if (body.policy !== POLICY_VERSION) throw new HttpError(400, "Please accept the Terms, Privacy Policy and Community Guidelines.");
      const hash = ipHash(clientIp(req));
      if ((await redis.cmd("EXISTS", `banip:${hash}`)) || (deviceHash && (await redis.cmd("EXISTS", `bandev:${deviceHash}`)))) throw new HttpError(403, "Access is suspended.");
      if (!(await allow(redis, `session:${hash}`, settings.sessionsPerHourPerIp, 3600))) throw new HttpError(429, "Too many new sessions. Try again later.");
      const nickname = DEFAULT_NAME;
      const token = crypto.randomBytes(32).toString("base64url");
      const avatarSeed = crypto.randomBytes(6).toString("hex");
      const newDevice = device ?? crypto.randomBytes(32).toString("base64url");
      if (existing) await db.query("UPDATE sessions SET nickname = $2 WHERE id = $1", [existing.id, nickname]);
      else await db.query(`INSERT INTO sessions (id, token_hash, nickname, avatar_seed, ip_hash, expires_at, device_hash, policy_version, policy_accepted_at)
        VALUES ($1,$2,$3,$4,$5, now() + make_interval(hours => $6), $7, $8, now())`,
        [crypto.randomUUID(), sha256(token), nickname, avatarSeed, hash, config.sessionHours, sha256(newDevice), POLICY_VERSION]);
      return send(res, 200, { session: { nickname, avatarSeed: existing?.avatar_seed ?? avatarSeed } },
        existing ? {} : { "set-cookie": [`sc_session=${token}; Max-Age=${config.sessionHours * 3600}; ${flags}`,
          `sc_device=${newDevice}; Max-Age=${30 * 86400}; ${flags}`] });
    }
    if (url.pathname.startsWith("/api/admin/")) return admin(req, res, url, clientIp(req));
    if (url.pathname.startsWith("/api/")) throw new HttpError(404, "Not found");

    // old page addresses
    const moved: Record<string, string> = { "/privacy": "/privacy-policy", "/safety": "/community-guidelines" };
    if (moved[url.pathname.replace(/\/$/, "")]) { res.writeHead(301, { location: moved[url.pathname.replace(/\/$/, "")] }); return void res.end(); }
    // static files and prerendered pages
    let file = path.join(DIST, path.normalize(url.pathname));
    if (!file.startsWith(DIST)) throw new HttpError(404, "Not found");
    if (!path.extname(file)) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) throw new HttpError(404, "Not found");
    res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer((req, res) => {
    if (config.production && config.trustProxy && req.headers["x-forwarded-proto"] === "http") {
      res.writeHead(301, { location: config.origin + (req.url ?? "/") });
      return void res.end();
    }
    res.setHeader("permissions-policy", "geolocation=(self), camera=(), microphone=(), payment=()");
    res.setHeader("cross-origin-opener-policy", "same-origin");
    res.setHeader("x-frame-options", "DENY");
    res.setHeader("content-security-policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    if (config.production) res.setHeader("strict-transport-security", "max-age=31536000");
    route(req, res).catch((e) => {
      if (!(e instanceof HttpError)) console.error("request failed:", e.message);
      if (!res.headersSent) send(res, e instanceof HttpError ? e.status : 500, { error: e instanceof HttpError ? e.message : "Something went wrong." });
    });
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
  server.on("upgrade", async (req, socket, head) => {
    socket.on("error", () => {});
    try {
      const me = req.url === "/ws" && sameOrigin(req) ? await sessionFrom(req) : null;
      if (!me) return void socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      wss.handleUpgrade(req, socket, head, (ws) => connection(ws, me, placeOf(req)).catch(console.error));
    } catch (e) { console.error(e); socket.destroy(); }
  });

  async function connection(ws: WebSocket, me: Session, placeHere: string) {
    const id = me.id;
    sockets.get(id)?.close(4000, "opened elsewhere");
    sockets.set(id, ws);
    devices.set(id, me.device_hash);
    await redis.cmd("SET", `dev:${me.device_hash}`, id, "EX", 60);
    clearTimeout(leaveTimers.get(id));
    // Events from one user are processed strictly in order.
    let chain = Promise.resolve();
    let burst = 0;
    const reset = setInterval(() => (burst = 0), 1000);
    ws.on("message", (raw) => {
      if (++burst > 20) return ws.close(4008, "flood");
      chain = chain.then(async () => {
        const e = JSON.parse(raw.toString()) as ClientEvent;
        await onEvent(me, e, placeHere);
      }).catch((err) => console.error("event failed:", err.message));
    });
    ws.on("close", async () => {
      clearInterval(reset);
      if (sockets.get(id) !== ws) return;
      sockets.delete(id);
      devices.delete(id);
      try {
        await redis.cmd("DEL", `dev:${me.device_hash}`);
        await dropLocation(id);
        await redis.cmd("ZREM", "online", id);
        await redis.cmd("ZREM", "mm:queue", id);
        const room = await matcher.room(id);
        if (!room) return;
        await publish(room.partner, { type: "peer_connection", connected: false });
        leaveTimers.set(id, setTimeout(async () => {
          leaveTimers.delete(id);
          if (await redis.cmd("ZSCORE", "online", id)) return; // reconnected (possibly elsewhere)
          await endRoom(id, null, "disconnected").catch(console.error);
        }, config.graceMs));
      } catch (e) { console.error(e); }
    });
    await touch(id);
    const room = await matcher.room(id);
    ws.send(JSON.stringify({ type: "ready", online: await online(), inRoom: !!room, peer: room ? await peerOf(room.partner) : undefined } satisfies ServerEvent));
    if (room) await publish(room.partner, { type: "peer_connection", connected: true });
  }

  // Retry waiting users (soft preferences relax over time), broadcast counts, expire data.
  let ticking = false;
  const tick = setInterval(async () => {
    if (ticking || sockets.size === 0) return; // an idle instance sends no Redis commands
    ticking = true;
    try {
      for (const id of await matcher.waiting()) if (sockets.has(id)) await match(id).catch((e) => console.error(e)); // one failure must not stall the rest
    } catch (e) { console.error(e); }
    try { await sweepTimers(); } catch (e) { console.error(e); } finally { ticking = false; }
  }, 1000);
  const presence = setInterval(async () => {
    if (sockets.size === 0) return;
    try {
      for (const id of sockets.keys()) {
        await touch(id);
        await redis.cmd("EXPIRE", `mm:p:${id}`, 7200);
        const dv = devices.get(id);
        if (dv) await redis.cmd("SET", `dev:${dv}`, id, "EX", 60);
      }
      await redis.cmd("ZREMRANGEBYSCORE", "online", 0, Date.now() - STALE_MS);
      const n = await online();
      for (const ws of sockets.values()) ws.send(JSON.stringify({ type: "online", online: n }));
    } catch (e) { console.error(e); }
  }, 10000);
  async function purge() {
    await ctx.reload();
    await db.query("DELETE FROM sessions WHERE expires_at < now()");
    await db.query("DELETE FROM reports WHERE created_at < now() - make_interval(days => $1)", [settings.reportRetentionDays]);
    await db.query("DELETE FROM moderation_events WHERE created_at < now() - make_interval(days => $1)", [settings.eventRetentionDays]);
    await db.query("DELETE FROM appeals WHERE created_at < now() - make_interval(days => $1)", [settings.reportRetentionDays]);
    await db.query("DELETE FROM report_evidence WHERE created_at < now() - make_interval(days => $1)", [settings.evidenceRetentionDays]);
    await db.query("UPDATE reports SET reported_ip_hash = NULL WHERE reported_ip_hash IS NOT NULL AND created_at < now() - interval '14 days'");
    await db.query("DELETE FROM privacy_requests WHERE closed_at < now() - make_interval(days => $1)", [settings.privacyRequestRetentionDays]);
    await db.query("DELETE FROM audit_log WHERE created_at < now() - make_interval(days => $1)", [settings.auditRetentionDays]);
    await db.query("DELETE FROM rooms WHERE created_at < now() - make_interval(days => $1)", [settings.roomRetentionDays]);
  }
  const retention = setInterval(() => purge().catch(console.error), 15 * 60000);
  await purge();

  return {
    server,
    reload: ctx.reload,
    async close() {
      [tick, presence, retention, ...leaveTimers.values()].forEach(clearTimeout);
      for (const ws of sockets.values()) ws.terminate();
      sockets.clear();
      await new Promise((r) => server.close(r));
      redis.close(); sub.close(); db.close();
    },
  };
}
