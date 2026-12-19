import crypto from "node:crypto";
import type { Redis } from "./redis.ts";
import type { Db } from "./db.ts";
import { DEFAULT_TOPICS } from "../shared/protocol.ts";
import { config } from "./config.ts";
import { isSevere } from "./filters.ts";

export const DEFAULT_SETTINGS = {
  messagesPer10s: 8,
  findsPerMinute: 20,
  sessionsPerHourPerIp: 30,
  strikesToSuspend: 10,
  reportRetentionDays: 90,
  eventRetentionDays: 30,
  roomRetentionDays: 7,
  evidenceRetentionDays: 30,
  auditRetentionDays: 365,
  privacyRequestRetentionDays: 30,
  helpLines: ["If you or someone else is in immediate danger, contact your local emergency services.",
    "You can leave any chat with End Chat, and you can Block or Report at any time."] as string[],
  blockedTerms: [] as string[],
  topics: DEFAULT_TOPICS,
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function loadSettings(db: Db): Promise<Settings> {
  const rows = await db.query<{ key: string; value: unknown }>("SELECT key, value FROM system_settings");
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) } as Settings;
}

export const ipHash = (ip: string) => crypto.createHmac("sha256", config.ipSecret).update(ip).digest("hex");

/** Fixed-window limiter shared by all server instances. */
export async function allow(redis: Redis, key: string, limit: number, seconds: number) {
  const n = await redis.eval<number>(
    "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n",
    [`rl:${key}`], [seconds]);
  return n <= limit;
}

const CONTACT = /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|org|io|me|ly|gg|xyz)\b|[\w.+-]+@[\w-]+\.\w+|(\+?\d[\s().-]?){9,}/i;

export function inspect(text: string, settings: Settings): { code: string; message: string } | null {
  if (CONTACT.test(text)) return { code: "contact_info", message: "Links, email addresses and phone numbers can't be sent." };
  const lower = text.toLowerCase();
  if (isSevere(text) || settings.blockedTerms.some((t) => t && lower.includes(t.toLowerCase())))
    return { code: "abusive", message: "That message breaks the community guidelines." };
  if (/(.)\1{29,}/u.test(text)) return { code: "spam", message: "That looks like spam." };
  return null;
}

/** True once the same text is sent three or more times in a row. */
export async function isRepeat(redis: Redis, id: string, text: string) {
  const hash = crypto.createHash("sha256").update(text.trim().toLowerCase()).digest("hex");
  const n = await redis.eval<number>(`
    if redis.call('HGET', KEYS[1], 'h') ~= ARGV[1] then redis.call('HSET', KEYS[1], 'h', ARGV[1], 'n', 0) end
    redis.call('EXPIRE', KEYS[1], 120)
    return redis.call('HINCRBY', KEYS[1], 'n', 1)`, [`dup:${id}`], [hash]);
  return n >= 3;
}
