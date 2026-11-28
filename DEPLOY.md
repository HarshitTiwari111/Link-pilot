# LinkPilot: live server par publish karna

Example names used below (replace with yours):
- Dashboard: `links.yourdomain.com`
- Cloak domain: `go.yourdomain.com` (you can add more later)
- Server: Ubuntu 22.04 / 24.04 VPS (1 GB RAM is enough)

## 1. Do NOT upload these files
- `start.bat`, `local-login.bat`, `reset-password.bat` (Windows only; start.bat has the local test password)
- `server/.env` from your PC (make a new one on the server)
- `server/scripts/local-login.mjs`, `server/.local-login-done`, `node_modules`, `server/backups`, `server/logs`

## 2. Server setup (one time)
```bash
# Node 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx
sudo npm install -g pm2
```
Database: use MongoDB Atlas (recommended, has backups) or install MongoDB on the server.

## 3. Upload code and install
Upload the LinkPilot folder to `/var/www/linkpilot` (Git or SFTP), then:
```bash
cd /var/www/linkpilot
npm run install-all
npm run build
node server/scripts/ensure-env.js     # creates server/.env with new random secrets
nano server/.env
```
Set these in `server/.env`:
```
NODE_ENV=production
HOST=127.0.0.1
PORT=5000
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.xxxxx.mongodb.net/linkpilot?retryWrites=true&w=majority
REQUIRE_ADMIN_2FA=true
BEHIND_CLOUDFLARE=true
TZ_OFFSET_MIN=330
```
Keep `JWT_ACCESS_SECRET` and `ENCRYPTION_KEY` as created. Never change `ENCRYPTION_KEY` later (2FA stops working).

## 4. Start with pm2
```bash
cd /var/www/linkpilot/server
pm2 start src/index.js --name linkpilot
pm2 save && pm2 startup     # run the command it prints, so it starts after reboot
pm2 logs linkpilot          # must show "LinkPilot running", and no [LIVE WARNING] lines
```

## 5. Cloudflare
1. Add your domain to Cloudflare. DNS: `A links -> server IP` and `A go -> server IP`, both **Proxied (orange cloud)**.
2. SSL/TLS mode: **Full (strict)**. Always Use HTTPS: ON.
3. SSL/TLS > Origin Server > Create Certificate (covers `*.yourdomain.com`). Save the two files on the server:
   `/etc/ssl/cf-origin.pem` and `/etc/ssl/cf-origin.key`.
4. Rest of the Cloudflare settings: SECURITY.md point 12.

## 6. Nginx
`/etc/nginx/sites-available/linkpilot`:
```nginx
server {
    listen 80;
    server_name links.yourdomain.com go.yourdomain.com;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl http2;
    server_name links.yourdomain.com go.yourdomain.com;   # add every new cloak domain here too
    ssl_certificate     /etc/ssl/cf-origin.pem;
    ssl_certificate_key /etc/ssl/cf-origin.key;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header CF-Connecting-IP $http_cf_connecting_ip;
        proxy_set_header CF-IPCountry $http_cf_ipcountry;
        proxy_set_header CF-Visitor $http_cf_visitor;
    }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/linkpilot /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 7. Firewall: only Cloudflare can reach the website
Visitor IP and country are read from Cloudflare headers, so nobody may reach the server directly.
```bash
sudo ufw allow OpenSSH
for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do sudo ufw allow from $ip to any port 80,443 proto tcp; done
sudo ufw enable
```

## 8. First login
1. Open `https://links.yourdomain.com`. A fresh database shows **Create Admin**: make your admin (strong password).
2. Scan the 2FA QR code with Google Authenticator / Authy and enter the code.
3. Domains page: add `go.yourdomain.com`.
4. All Links: add a link and open `https://go.yourdomain.com/your-slug` to check the redirect.

## 9. Updating later
Upload the new files (same list as step 1 stays off the server), then:
```bash
cd /var/www/linkpilot && npm run install-all && npm run build && pm2 restart linkpilot
```

## 10. Adding a new cloak domain later
Cloudflare DNS (orange cloud) -> add the name to `server_name` in nginx -> `sudo nginx -t && sudo systemctl reload nginx` -> add it on the Domains page.
If the domain is in a different Cloudflare account/zone, create an Origin Certificate for it too and add one more `server {}` block.

## Health check
`https://links.yourdomain.com/api/health` gives `{"ok":true,"db":"up"}`. You can use it with UptimeRobot.
