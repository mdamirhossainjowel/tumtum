# Legal pages status

All pages are drafts written for the operator. **None has been reviewed by a lawyer.** Do not launch until they have been.

| Page | Route | Status | Placeholders still to fill |
|---|---|---|---|
| Privacy Policy | /privacy-policy | drafted — needs lawyer review | operator name, country, privacy email, hosting providers and regions, log and backup retention, legal bases, response period |
| Terms of Service | /terms | drafted — needs lawyer review | operator name, country, governing law and dispute process, limitation of liability wording |
| Community Guidelines | /community-guidelines | drafted — needs lawyer review | none required; check enforcement wording |
| Age and Child Safety | /age-safety | drafted — needs lawyer review | age-assurance decision, child-safety reporting duties |
| Cookie Policy | /cookie-policy | drafted — needs lawyer review | none; update if any non-essential technology is ever added (consent must come first) |
| Copyright Policy | /copyright-policy | drafted — needs lawyer review | operator name, country, which safe-harbour regime (if any) applies |
| Contact | /contact | drafted — needs lawyer review | general email, privacy email, law-enforcement channel |

## Tokens replaced at build time
`{{OPERATOR}}`, `{{COUNTRY}}`, `{{EMAIL}}`, `{{PRIVACY_EMAIL}}`, `{{VERSION}}` (current: 2026-12-18). Unset values must show a visible marker such as [OPERATOR NAME — NOT SET].

## Policy acceptance
The version and time of acceptance are stored with each temporary session. When any policy changes materially, update `{{VERSION}}` and require acceptance again.

## Still needed outside this folder
Retention values shown in the Privacy Policy must match the administration settings; update both together.
