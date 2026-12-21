# Deploy on Render (free)

1. Put the project on GitHub (node_modules, dist and .env are already ignored).
2. Render dashboard -> New -> Blueprint -> pick the repo. It reads `render.yaml` and creates
   the web service, PostgreSQL and Key Value (Redis).
3. When asked, fill OPERATOR_NAME, OPERATOR_COUNTRY, CONTACT_EMAIL, PRIVACY_EMAIL
   (these are baked into the legal pages at build time; change them -> redeploy).
4. Settings -> Custom Domains: add `www.tumtum.fun` (and `tumtum.fun`). Render shows a CNAME target;
   add it at Hostinger DNS (Name `www`, type CNAME). HTTPS is automatic.
5. Create the first admin: Render service -> Shell -> `npm run create-admin` (see README for arguments).
6. Keep awake (free plan sleeps after ~15 min without requests): UptimeRobot -> HTTP monitor,
   URL `https://www.tumtum.fun/api/health`, every 5 minutes.

Free-plan limits (verify on render.com): the free Postgres can expire after a period, and the
service may restart. Move to a small VPS when traffic grows.
