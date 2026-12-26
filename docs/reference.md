# Reference

## Layout
    server/     app.ts (HTTP + WebSocket), matching.ts, safety.ts, admin.ts,
                db.ts and redis.ts (small built-in clients), http.ts, config.ts, index.ts
    web/        pages.tsx, Chat.tsx, useChat.ts, Admin.tsx, ui.tsx, styles.css
    shared/     protocol.ts (event types used by both sides)
    migrations/ numbered SQL files
    scripts/    build, migrate, create-admin
    tests/      e2e.test.ts

## Data
PostgreSQL (`migrations/001_init.sql`): sessions, rooms, participants, blocks, reports, moderation_events,
appeals, admin_users, audit_log, system_settings (limits, retention, blocked terms, topics).
Redis: queue, preferences, active rooms, blocks, recent partners, presence, rate limits,
friends / invitations / timers (see docs/compliance/DATA_RETENTION_POLICY.md), admin sessions. There is no server-side message buffer; report evidence exists only when the reporter selects messages and consents.
Messages have no database table.

## HTTP API
Non-GET requests need `Content-Type: application/json` (where there is a body) and an `Origin` equal to `APP_ORIGIN`.

| Route | Purpose |
|---|---|
| GET /api/config | topics, online count |
| GET /api/health | database and Redis check |
| GET /api/session | current session or null |
| POST /api/session `{adult:true, policy}` | create a 24 h session cookie |
| DELETE /api/session | delete the session |
| POST /api/appeal `{message}` | appeal a suspension (identified by device cookie) |
| GET, POST /api/admin/appeals `{id, action:"accept"\|"reject"}` | review appeals (moderator+) |
| POST /api/admin/login `{username,password}` | admin cookie (8 h) |
| POST /api/admin/logout | sign out |
| GET /api/admin/overview | counts and health (viewer+) |
| GET /api/admin/reports, /events | moderation queues (moderator+) |
| POST /api/admin/reports `{id, action:"suspend"\|"dismiss"}` | resolve (moderator+) |
| POST /api/admin/suspend `{sessionId}` | suspend (moderator+) |
| GET, PUT /api/admin/settings; GET /api/admin/audit | configuration (admin) |

## WebSocket (`/ws`, authenticated by the session cookie and Origin)
JSON messages; exact fields are in `shared/protocol.ts`.

Client to server: `find` (also Skip/Next), `leave`, `message`, `typing`, `icebreaker`, `correction`, `block`, `report`, `ping`.

Server to client: `ready`, `online`, `searching`, `matched`, `message`, `typing`, `safety_note`, `icebreaker`, `correction`,
`peer_connection`, `ended`, `report_received`, `error`.

Close codes: 4000 opened elsewhere, 4003 suspended, 4008 flooding.

## Matching
One Lua script in Redis selects and claims a partner atomically, so no user can be in two rooms.

1. Skip yourself, offline users (no heartbeat for 35 s; removed from the queue), users already in a room, and blocked pairs.
2. "Near me": positions are rounded to ~2 km and held only in Redis. A person's search area grows with their wait: 5 km, 25 km, 100 km, same country (if both declared one), then anywhere. Nearer partners score higher. Distances are never sent to clients; 10 near-me searches per hour per session.
3. Apply both sides' preferences: language exchange (each speaks what the other practises), partner language, partner country, "shared interest only".
3. Each person's preferences stop applying after they have waited 15 s. Blocks never relax.
4. Recent partners (30 min) are skipped until both have waited 15 s.
5. Rank: same language, then number of shared interests, then same country, then longest wait.

Waiting users are retried every second. The oldest 500 queue entries are considered per attempt.

## Security and privacy
- Session tokens are random, stored hashed, in HttpOnly SameSite=Strict cookies (Secure in production).
- Origin checks on writes and WebSocket upgrades; parameterised SQL; React output escaping; CSP.
- IP addresses are stored only as keyed HMACs. Message text is not logged.
- Limits on sessions, matching, messages, reports and admin logins; contact-detail, repeat and term filters.
- Admin passwords use scrypt; roles and an audit log.

## Known limits before a public launch
- Age is self-declared. There is no age verification.
- Blocks (30 days) and bans follow a random device cookie, so clearing cookies evades them. Blocks live in Redis: enable persistence in production. IP-based bans can affect shared networks.
- Near-me matching can leak rough proximity to someone who creates many sessions at different places; the limits slow this but do not stop it.
- Word, money and age filters are simple rules that miss things and can misfire. Review automatic underage reports.
- Abuse detection is rules only, with an empty term list by default. No machine-learning moderation.
- `db.ts` and `redis.ts` are hand-written because libraries could not be installed. Replace them with `pg` and `ioredis`.
- Built on React and `ws`, not Next.js and Socket.IO.
- The interface is English only (`web/i18n.ts` is a no-op kept for the `useT()` API). There is no language selection; only an optional country preference. Every user is "Tum Tum Tedao" unless they type a pseudonym in the lobby; it is kept only in page memory and in the short-lived matching preferences, never in localStorage or the session row.
- Privacy policy and terms are drafts that need legal review. No third-party security review or load test.
- Monetisation: nothing built; no ads or payments.

- Optional "Show my city and country to my chat partner" (`prefs.showPlace`): the server builds "City, Country" from the connection headers (`x-vercel-ip-city`/`x-vercel-ip-country`, or Cloudflare `cf-ipcity`/`cf-ipcountry`), keeps it only in the temporary match prefs (`mm:p:<id>`, max 2 h) and deletes it when the chat ends. Never written to the database. Without those headers (e.g. local dev) nothing is shown.

## TumTum Night, missions, mystery reveal
- **TumTum Night** (`server/night.ts`, exposed as `night` in `/api/config`): daily themed window, theme by weekday (`NIGHT_THEMES` in `shared/protocol.ts`). Env: `NIGHT_TZ_OFFSET_MIN` (default 360 = Bangladesh), `NIGHT_START` (hour, default 21), `NIGHT_HOURS` (default 2), `NIGHT_ENABLED=0` to switch off. The theme is a special topic string; joiners are matched with `similarOnly`. Nothing stored.
- **Missions**: `matched.mission` (same index for both) is shown as a card after 40 s; the 🎯 button sends `{type:"mission"}` (5/min) and both get the same new mission.
- **Mystery reveal**: `reveal_ask` / `reveal_reply` with Redis key `rv:<room>` (1 h, deleted when the chat ends). On mutual consent each side gets the other's self-declared `country` and topics from the match prefs. The "≥ 10 messages" gate is client-side only (the server stores no messages).

## Message masking
`inspect()` still rejects spam and bad nicknames, but abusive words, links, emails and phone numbers (also Bengali digits, stretched or separated letters) are no longer blocked in chat: `maskText()` (server/safety.ts) replaces them with `*` and the masked text is sent to BOTH people. Counts still go to `moderation_events`. The original text is never stored.

## Vibe, daily question, streaks, theme
- `Prefs.vibe` (index into `VIBES`, validated in `cleanPrefs`) is copied to `Peer.vibe` at match time. Preset only.
- `DAILY_TOPIC` is allowed in `cleanPrefs`; its opener index is `dailyIndex()` (UTC day), so everybody sees the same question. The lobby button joins it with `similarOnly`.
- Streak/badges: `web/stats.ts`, localStorage only. Theme: `data-theme` on `<html>` + `sc_theme` in localStorage; CSS variables in `web/styles.css`.

## Removed
Chat ratings (thumbs up/down + `rep:` reputation counters) and kind words were removed: they stored data or added little. Reports and blocks remain the safety tools.
