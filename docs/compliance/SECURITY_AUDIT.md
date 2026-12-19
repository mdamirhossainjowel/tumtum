# Security audit (internal, self-review)

Status: honest self-audit by the developer. It is not a penetration test and not a certification. No system is breach-proof.

## Scope
Node 22 server (`ws`, hand-written PostgreSQL and Redis clients), React + Tailwind frontend, intended hosts: Neon PostgreSQL, managed Redis, a host that keeps WebSockets alive.

## Findings and status

| # | Area | Finding | Status |
|---|---|---|---|
| 1 | Sessions | Random 256-bit tokens; only hashes stored; HttpOnly, SameSite=Strict, Secure in production | Done |
| 2 | WebSocket | Upgrade requires valid session cookie and matching Origin; flood close at 20 events/s; 8 KB frames | Done |
| 3 | CSRF | Non-GET requests require Origin equal to `APP_ORIGIN`; SameSite=Strict | Done |
| 4 | CORS | No CORS headers are sent; same-origin only | Done |
| 5 | SQL injection | All queries are parameterised; migrations use static SQL | Done |
| 6 | XSS | React escapes output; CSP `default-src 'self'`; nicknames strip control and angle-bracket characters | Done |
| 7 | Headers | CSP, nosniff, no-referrer, frame-ancestors none; HSTS in production | Done |
| 8 | Rate limits | Messages, searches, new sessions per IP hash, reports, near-me searches, invitations, login, appeals | Done |
| 9 | Admin | scrypt hashes, roles, 8 h sessions, login rate limit, audit log | Done |
| 10 | Evidence | No server-side message recording; evidence only from the reporter after confirmation, stored separately | Done |
| 11 | Location | Rounded to ~2 km, not stored in PostgreSQL, stripped after matching, never sent to clients | Done |
| 12 | Age | Age is a self-declared checkbox; not reliable. Rules catch some under-18 statements | **Open (limitation)** |
| 13 | Database client | Hand-written PostgreSQL and Redis clients are less tested than `pg` and `ioredis` | **Open: replace before launch** |
| 14 | Neon | The hand-written client does not support `channel_binding=require`; use `sslmode=require` without channel binding. Not tested against Neon | **Open: test on Neon** |
| 15 | Redis | Needs `requirepass` or ACL users and TLS (`rediss://`); private network if possible. Block lists, friends and counters live in Redis, so persistence and eviction policy must be chosen deliberately (`noeviction` recommended) | **Open: operator** |
| 16 | Dependencies | `npm audit` could not be run offline in the build environment | **Open: run before launch** |
| 17 | Pen test | No third-party penetration test | **Open** |
| 18 | Ban evasion | Bans follow a cookie and an IP hash; clearing cookies and changing network defeats them | **Open (limitation)** |
| 19 | Near-me | Someone with many sessions at different places could infer rough proximity; limits slow this down | **Open (limitation)** |
| 20 | Filters | Rule-based word, money and age filters miss things and misfire | **Open (limitation)** |
| 21 | HTTPS | Terminate TLS at the proxy and forward WebSocket upgrades (operator). With `TRUST_PROXY=1` in production the app also redirects plain HTTP to `APP_ORIGIN` | **Partly done; operator must configure TLS** |
| 22 | Logs | Ensure proxy and application logs never contain message text; set IP log retention | **Open: operator** |
| 23 | Secrets | `.env` is excluded from the zip and git; keep secrets out of the frontend | Done |

## Recommended before launch
Replace the DB clients; run `npm audit`; test on Neon and the chosen Redis; configure TLS, Redis auth and backups; arrange an external penetration test; review the incident plan with a lawyer. **[LAWYER REVIEW]** for any legal conclusions.
