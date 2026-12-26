// TumTum Night: a daily themed window. Pure time arithmetic, nothing is stored.
import { NIGHT_THEMES, nightTopic } from "../shared/protocol.ts";

export interface NightInfo { active: boolean; name: string; emoji: string; topic: string; startsAt: number; endsAt: number }

/** Read the env on every call so it can be changed (and tested) without a restart. */
export function nightInfo(now = Date.now()): NightInfo | null {
  const env = process.env;
  if (env.NIGHT_ENABLED === "0") return null;
  const offset = Number(env.NIGHT_TZ_OFFSET_MIN ?? 360) * 60000; // default: Bangladesh time (UTC+6)
  const hour = Number(env.NIGHT_START ?? 21), hours = Math.min(Math.max(Number(env.NIGHT_HOURS ?? 2), 0.5), 24);
  const day = 86400000, midnight = Math.floor((now + offset) / day) * day - offset; // local midnight, as a UTC time
  for (let d = -1; d <= 1; d++) {
    const startsAt = midnight + d * day + hour * 3600000, endsAt = startsAt + hours * 3600000;
    if (now >= endsAt) continue;
    const weekday = new Date(startsAt + offset).getUTCDay();
    const th = NIGHT_THEMES[weekday];
    return { active: now >= startsAt, name: th.name, emoji: th.emoji, topic: nightTopic(th.name), startsAt, endsAt };
  }
  return null;
}
