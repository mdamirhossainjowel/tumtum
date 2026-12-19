# Incident response plan

Status: draft internal procedure. **[LAWYER REVIEW]** the notification sections. Incident lead: [NAME — NOT SET]. Contact: [SECURITY EMAIL — NOT SET].

## Severity
- **Critical:** confirmed unauthorised access to PostgreSQL, Redis or admin accounts; exposure of personal data.
- **High:** suspected compromise, active exploitation, third-party provider breach affecting us.
- **Medium:** abuse of sessions or WebSocket at scale, denial of service.
- **Low:** isolated bug without data exposure.

## Steps
1. **Detect and log.** Record time, reporter, symptoms in the `security_incidents` register (admin dashboard). Keep timestamps.
2. **Classify** severity; assign the incident lead.
3. **Contain.** Cut access first: rotate credentials, revoke sessions (flush admin sessions), block routes, take the service offline if needed.
4. **Investigate.** Scope, data involved, time window. Preserve evidence. Do not log message content.
5. **Recover.** Patch, restore, rotate secrets (database password, Redis password, `IP_HASH_SECRET`), verify, return to service.
6. **Notify.** Decide with a lawyer whether regulators and users must be told and by when (for example 72 hours under GDPR when it applies) **[LAWYER REVIEW]**. Notify affected users where required.
7. **Review.** Write a post-incident report: cause, impact, fixes, lessons. Update this plan.

## Scenario notes
- **Database access:** rotate credentials, check `audit_log`, `reports`, `report_evidence`; passwords hashes (scrypt) of admins must be reset.
- **Redis compromise:** assume friends lists, block lists and counters are exposed (all keyed by hashes); flush the keys, rotate password, enable TLS and auth.
- **WebSocket incident:** review Origin and cookie checks, rate limits; restart to drop connections.
- **Personal data exposure:** identify what, how many, and whether the data can identify anyone.
- **Session abuse:** suspend sessions and devices; tighten limits.
- **Admin compromise:** disable the account, reset all admin passwords, review the audit log.
- **Third-party incident:** follow the provider's notice, rotate keys, stop sending data if necessary.

No system is breach-proof; this plan reduces harm and time to recovery.
