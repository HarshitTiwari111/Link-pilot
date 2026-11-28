# LinkPilot security

## Built into the code

| # | Point | How it works in LinkPilot |
|---|---|---|
| 1 | JWT + Refresh Token | Access token (JWT, 15 min) in `lp_at` cookie. Refresh token (random, 7 days) in `lp_rt` cookie, only its SHA-256 hash is stored in MongoDB. Every refresh gives a new refresh token (rotation). If an old refresh token is used again later, every session of that login is closed and the user gets a "Suspicious session" alert. |
| 2 | Roles | Admin (everything: links, domains, users, settings, audit logs, backups) and User (links only). Checked on the server for every request (`server/src/roles.js`). Role change logs the user out so the new role applies right away. |
| 3 | bcrypt | Passwords hashed with bcrypt, cost 12. |
| 4 | HTTPS + HttpOnly cookies | Cookies are `HttpOnly`, `SameSite=Strict`, and `Secure` when `NODE_ENV=production`. In production every http request is redirected to https and HSTS is sent. |
| 5 | Helmet, CORS, Rate limit | Helmet security headers + Content Security Policy. CORS allows only LinkPilot itself (plus `CORS_ORIGINS` if set). Rate limits: login 10 wrong tries / 15 min per IP, API 600 / 15 min, cloak links 300 / min per IP. Account locks for 15 min after 5 wrong passwords. |
| 6 | Validation + sanitizing | Every input checked with **Zod**. MongoDB operator keys (`$gt`, `$where`, dotted keys) removed from every request (NoSQL injection). Names cleaned of HTML (XSS). React escapes all output. Body size limit 20 KB. Cross-site POSTs blocked (Origin check). |
| 7 | `.env` secrets | `JWT_ACCESS_SECRET`, `ENCRYPTION_KEY`, `MONGODB_URI`, SMTP password: only in `server/.env`. `start.bat` creates random secrets. Never commit `.env`. |
| 9 | Audit logs | Login, failed login, lock, logout, 2FA, link create / edit / on-off, domain add, user add / role / password / remove, settings, backups. Page: **Audit Logs** (Admin). |
| 10 | 2FA | TOTP (Google Authenticator, Microsoft Authenticator, Authy). Required for Admin, optional for User (Security page). 2FA secret stored encrypted (AES-256-GCM). Admin can reset 2FA for a user who lost their phone. |
| 13 | Backups + monitoring | Automatic backup every 24 h into `server/backups/` (keeps 14), "Backup now" on the Security page, restore with `node scripts/restore.js <name>`. Health check: `GET /api/health`. Server errors written to `server/logs/error.log`. Failed backup alerts Admins. |
| 14 | Login alerts | New device / location login, account locked, suspicious session: alert on the Security page (red count on the bell). Also emailed if `SMTP_*` and `ALERT_EMAIL_TO` are set in `.env`. |

**11. File upload validation:** LinkPilot has no file upload, so there is nothing to validate. If uploads are added later, check file type by content (not name), limit size, rename files and store them outside the public folder.

## Needs setup outside the code

### 8. MongoDB Atlas
1. Create a cluster (M10 or higher has automatic backups; M0 free does not).
2. **Database Access:** create a user only for LinkPilot with role "Read and write to any database" (or only the `linkpilot` database). Long random password.
3. **Network Access:** add only your server's IP. Never `0.0.0.0/0`.
4. Encryption at rest and TLS are on by default in Atlas. Keep them on.
5. **Backup:** turn on Cloud Backup (continuous / snapshots) for the cluster.
6. Put the connection string in `server/.env`:
   `MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.xxxxx.mongodb.net/linkpilot?retryWrites=true&w=majority`

### 12. Cloudflare WAF + DDoS
1. Add the dashboard domain and every cloak domain to Cloudflare (nameservers), proxy ON (orange cloud).
2. **SSL/TLS:** mode **Full (strict)**, "Always Use HTTPS" ON, Minimum TLS 1.2.
3. **Security > WAF:** turn on Cloudflare Managed Ruleset (free plan: Free Managed Ruleset).
4. **Security > WAF > Rate limiting rules:** e.g. path `/api/auth/login`, 10 requests / 1 min per IP, Block.
5. **Security > Bots:** Bot Fight Mode works for the whole Cloudflare zone. Keep it OFF on a zone that has cloak domains (it can block real clicks). If the dashboard domain is in its own zone, you can turn it ON there.
6. DDoS protection is automatic on every proxied domain.
7. On the server firewall, allow ports 80 / 443 only from Cloudflare IP ranges (cloudflare.com/ips).
8. Optional: protect the dashboard domain with Cloudflare Access (Zero Trust) so only your team can open it.

## Live server checklist
- Full steps: see DEPLOY.md
- `NODE_ENV=production`, `HOST=127.0.0.1`, `BEHIND_CLOUDFLARE=true` in `server/.env`
- Nginx in front with SSL, proxy to `127.0.0.1:5000` (LinkPilot trusts proxy headers only from the same machine)
- Run with pm2: `pm2 start src/index.js --name linkpilot` from the `server` folder
- `REQUIRE_ADMIN_2FA=true`
- Copy `server/backups/` to another place (Google Drive / S3) regularly, or use Atlas backups
