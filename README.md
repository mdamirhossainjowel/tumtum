# TumTum

Anonymous, text-only chat between random adults. React + Tailwind, Node + WebSocket (`ws`), PostgreSQL, Redis.

## Run locally
Needs Node 22+, PostgreSQL 14+, Redis 6+.

    npm install
    cp .env.example .env        # set DATABASE_URL and IP_HASH_SECRET
    npm run migrate
    ADMIN_PASSWORD='at-least-12-characters' npm run create-admin -- yourname
    npm run build
    npm start                   # http://localhost:3000, admin at /admin

To chat with yourself, use two different browsers (or one normal and one private window).
`APP_ORIGIN` must exactly match the address in the browser.



## Updating
    npm run migrate
    npm run build
    npm start

## Test
The tests **erase** the database and Redis DB they are given. Never point them at real data.

    TEST_DATABASE_URL=postgres://user:pass@localhost:5432/sc_test TEST_REDIS_URL=redis://localhost:6379/9 npm test

`npm run typecheck` needs the dev dependencies installed.


## Deploy
Use a host that keeps a process and WebSockets alive (a VPS, Fly.io, Render, Railway or similar), not serverless functions.
Add managed PostgreSQL (`?sslmode=require` for TLS) and Redis (`rediss://`).

- Build: `npm install && CONTACT_EMAIL=you@example.com npm run build`
- Release: `npm run migrate`
- Start: `npm start`
- Set `NODE_ENV=production`, `APP_ORIGIN=https://your.domain`, a random `IP_HASH_SECRET`.
- Terminate HTTPS at the proxy and forward WebSocket upgrades on `/ws`. Set `TRUST_PROXY=1` only if the
  proxy sets `X-Forwarded-For` itself; otherwise all visitors share one IP limit.
- Several instances can run against the same Redis and PostgreSQL (delivery uses pub/sub). This has not been load-tested.

See `docs/reference.md` for architecture, API, events, matching, schema, security and what is not built.


## Privacy, safety and legal pages (added 2026-12-18)

- Public pages (drafts, **a lawyer must review them before launch**): `/privacy-policy`, `/terms`, `/community-guidelines`, `/age-safety`, `/cookie-policy`, `/copyright-policy`, `/contact`. Source text: `web/legal.ts`.
- Fill in the operator details before building, otherwise the pages show visible placeholders: `OPERATOR_NAME`, `OPERATOR_COUNTRY`, `CONTACT_EMAIL`, `PRIVACY_EMAIL` (see `.env.example`), then `npm run build`.
- After updating run `npm run migrate` (adds `migrations/003_privacy.sql`).
- Messages are never stored. A report includes message text only if the reporter selects messages and confirms.
- Location is held in memory only while searching. The device cookie lasts 30 days. "Delete all my data" removes friends, ratings and the device's own block list.
- Features: mood, 5-minute speed chat, friends (mutual, revocable), post-chat rating (private), reactions, mini-games, help button.
- Compliance documents: `docs/compliance/` (retention, security audit, moderation, incident response, law-enforcement requests, international checklist, legal pages status).
- Admin roles: viewer = overview and counts; moderator = reports, appeals, events, evidence, privacy requests; admin = settings, audit log, law-enforcement records, security incidents.

## Translation
There is no automatic translation: messages are delivered exactly as typed. Users pick a chat language and are matched with people who speak it.

## Installable app and install counter
TumTum is an installable web app (manifest + a service worker that caches nothing). The header shows **Install app** where the browser supports it (Android/desktop Chrome show the real install prompt; on iPhone it shows the Add to Home Screen hint). Each install, or first launch from the home screen, adds 1 to an anonymous counter (`counters` table, shown in the admin overview as "App installs (approx.)"). It is approximate: it counts once per browser storage, so clearing site data and reopening the app can count again, and installs can't be told apart from a forged request beyond a 5/day/network limit. Run `npm run migrate` after updating (adds `004_installs.sql`).
