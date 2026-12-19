# Privacy implementation

Status: draft engineering document. Items marked **[LAWYER REVIEW]** need a qualified lawyer. Operator: [OPERATOR NAME — NOT SET], [COUNTRY — NOT SET]. Privacy contact: [PRIVACY EMAIL — NOT SET].

## Principles used
- No accounts, no email, no ID documents.
- Messages are relayed, not stored. Only user-selected report evidence is kept.
- IP addresses are only used in memory; stored only as keyed HMAC-SHA256 hashes.
- Every Redis key has a TTL. Every PostgreSQL table with personal or safety data has a purge rule.
- Location is optional, rounded, never shown, and removed as soon as it is no longer needed.

## What is processed

| Data | Where | Purpose | Kept |
|---|---|---|---|
| Nickname, avatar seed, token hash, policy version and acceptance time | PostgreSQL `sessions` | Run the session | 24 h |
| IP hash (keyed HMAC of the IP) | `sessions.ip_hash`, ban keys, `reports.reported_ip_hash` | Abuse limits and bans | 24 h; 14 days on reports |
| Device hash (SHA-256 of a random cookie value) | `sessions`, Redis keys | Blocks, bans, friends, rating counters | 24 h in sessions; up to 30 days in Redis |
| Matching preferences | Redis `mm:p` | Find a partner | 2 h max |
| Rounded location (about 2 km) | Redis `mm:p` only | "Near me" matching | Until match, cancel or socket close |
| Active room state | Redis `mm:r`, PostgreSQL `rooms` | Deliver messages, end chats | Redis 24 h max, removed on end; `rooms` 7 days |
| Messages | Memory and Redis pub/sub in transit | Delivery | Not stored |
| Report evidence (user-selected messages) | PostgreSQL `report_evidence` | Moderation | 30 days |
| Reports, blocks, moderation events, appeals | PostgreSQL | Safety | Reports 90 d; events 30 d; appeals 90 d; blocks end with the session |
| Block list keyed by device | Redis | Never rematch | 30 days |
| Friends list | Redis, keyed by device | Reconnect friends | 30 days sliding |
| Rating counters | Redis, keyed by device | Slight matching priority | 30 days |
| Privacy requests (optional reply email) | PostgreSQL `privacy_requests` | Answer requests | 30 days after closed |

## Features and how they respect privacy
- **Sessions:** random token in an HttpOnly SameSite=Strict cookie; only its hash is stored.
- **Location:** browser permission required; rounded server-side; no distance or location appears in any API response or WebSocket event; at most 10 near-me searches per hour; search widens 5 km → 25 km → 100 km → same country (if both declared) → anywhere.
- **Friends:** both users must agree; random code; either side removes it for both; blocking removes it; invitations reach only online, idle friends; 10 attempts per hour.
- **Ratings:** once per chat and once per day per partner; never displayed; never exclude anyone.
- **Evidence:** the reporter sees and confirms exactly what will be sent. No silent recording.
- **Delete all my data:** removes the session row, preferences, friends list, rating counters and cookies. Reports, moderation events and others' hashed block entries stay until they expire.

## Not covered / open points
- Hosting regions and international transfers: [OPERATOR TO COMPLETE]. **[LAWYER REVIEW]**
- Backups (Neon/Redis): retention must be configured and documented. **[LAWYER REVIEW]**
- Web server or proxy logs may hold IPs; retention must be set by the operator.
- Legal bases, DPIA need, representative or DPO duties: **[LAWYER REVIEW]**.
