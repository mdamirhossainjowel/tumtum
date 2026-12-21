# Deploy on Vercel

Untested on Vercel from here: do a preview deployment first and test with two browsers.

## 1. Databases (outside Vercel)
- PostgreSQL: Neon (free, no card usually) -> copy the connection string (`sslmode=require`; `channel_binding=require` is NOT supported, remove it).
- Redis: needs a plain Redis URL (`redis://` or `rediss://`). This app sends a few Redis commands per second
  per connected instance, so avoid plans that cap or bill per command (e.g. a free per-command quota will run out).
  Prefer a plan with a memory limit instead of a command limit (e.g. Redis Cloud free tier) - check its terms.

## 2. Vercel project
- Import the GitHub repo. Framework preset: Other. `vercel.json` already sets build command, output dir `dist`,
  rewrites and security headers. Fluid compute must be on (default for new projects).
- Environment variables (Production AND Preview):
  `DATABASE_URL`, `REDIS_URL`, `APP_ORIGIN=https://www.tumtum.fun`, `TRUST_PROXY=1`,
  `IP_HASH_SECRET` (random, 32+ chars), `OPERATOR_NAME`, `OPERATOR_COUNTRY`, `CONTACT_EMAIL`, `PRIVACY_EMAIL`.
- Build runs `npm run migrate` then `npm run build`, so DATABASE_URL must be set for builds.
- Domain: Settings -> Domains -> add `www.tumtum.fun`, set the DNS record Vercel shows at Hostinger.
- First admin: run `npm run create-admin` on your own computer with the same DATABASE_URL/REDIS_URL in `.env`.

## 3. What to know
- WebSocket connections are closed when the function reaches `maxDuration` (set to 300 s in vercel.json; if
  your plan allows less/more, change it). The site reconnects automatically and restores the chat room.
- Idle instances send no Redis commands. An instance stays alive while someone is connected to it.
- Keep-warm ping (optional): UptimeRobot -> `https://www.tumtum.fun/api/health` every 5 minutes.
- Vercel has no always-on server. If chats get cut or timers misbehave under load, use a small VPS instead.
