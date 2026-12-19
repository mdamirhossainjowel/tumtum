# Data retention policy

Status: draft. Values are defaults; administrators can change some in the dashboard. **[LAWYER REVIEW]** the periods against the operator's legal duties. Operator: [OPERATOR NAME — NOT SET].

## PostgreSQL

| Table | Content | Retention | Removed by |
|---|---|---|---|
| sessions | nickname, avatar seed, token hash, ip_hash, device_hash, policy version and time, suspension | 24 h (expiry) | Scheduled purge every 15 min |
| rooms / participants | start, end, reason | 7 days | Scheduled purge |
| blocks | session pairs | With the session | Cascade |
| reports | reason, details, hashed IP | 90 days; `reported_ip_hash` nulled after 14 days | Purge |
| report_evidence | messages the reporter chose | 30 days | Purge |
| moderation_events | session id and rule kind | 30 days | Purge |
| appeals | appeal text | 90 days | Purge |
| privacy_requests | request text, optional reply email | 30 days after closed | Purge |
| audit_log | admin actions | 365 days | Purge |
| admin_users, system_settings | accounts, settings | While needed | Manual |
| law_enforcement_requests, security_incidents | internal records | [RETENTION TO BE DECIDED WITH LAWYER] | Manual |

## Redis (all keys carry a TTL)
Preferences and location 2 h max; active room 24 h max (deleted on end); recent partners 30 min; last-room pointer 10 min; block lists 30 days; friends 30 days sliding; friend invitations 60 s; rating counters 30 days; rate limits seconds to 1 h; strikes 1 h; ban keys 24 h; presence under 1 min; translation cache 1 h; admin sessions 8 h.

## Messages
Not stored. Only user-selected report evidence is kept (30 days).

## Deletion
- **Self-service:** Delete all my data removes session, preferences, friends list, rating counters and cookies.
- **Requests:** via the contact form or [PRIVACY EMAIL — NOT SET]; moderators handle them and record the outcome in the audit log.
- **Not deleted on request:** reports, moderation events and others' hashed block entries, until expiry, because they protect users. **[LAWYER REVIEW]**

## Backups
Operator must set and document backup schedule and expiry for Neon and Redis. Deleted data may remain in backups until they expire. [OPERATOR TO COMPLETE] **[LAWYER REVIEW]**

## Logs
Application logs must not contain message text. Proxy and host logs may contain IPs; set retention to the shortest workable period [OPERATOR TO COMPLETE].
