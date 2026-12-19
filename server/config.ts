const env = process.env;
export const config = {
  port: Number(env.PORT ?? 3000),
  origin: env.APP_ORIGIN ?? "http://localhost:3000",
  production: env.NODE_ENV === "production",
  databaseUrl: env.DATABASE_URL ?? "",
  redisUrl: env.REDIS_URL ?? "redis://localhost:6379",
  ipSecret: env.IP_HASH_SECRET ?? "",
  trustProxy: env.TRUST_PROXY === "1",
  timedMs: Number(env.TIMED_CHAT_MS ?? 300000),
  timedAskMs: Number(env.TIMED_ASK_MS ?? 30000),
  sessionHours: 24,
  graceMs: Number(env.DISCONNECT_GRACE_MS ?? 15000),
  relaxMs: Number(env.MATCH_RELAX_MS ?? 15000),
};
