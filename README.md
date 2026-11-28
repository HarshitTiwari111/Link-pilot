# LinkPilot (MERN)

MongoDB + Express + React + Node. Language: sirf JavaScript.

Article mein cloak link lagao (`go.aapkadomain.com/offer1`), destination dashboard se kabhi bhi badlo.

## Folder

```
LinkPilot/
  server/   Express + MongoDB (API + cloak redirect)
  client/   React (dashboard)
```

## Localhost par chalana (Windows)

Chahiye: **Node.js** (18 ya upar) aur **MongoDB** (MongoDB Community Server, service chal rahi ho).

1. LinkPilot folder mein terminal kholo.
2. Packages install:
   ```
   npm run install-all
   ```
3. Secrets wali `.env` file banao (khud random secrets bharta hai):
   ```
   node server/scripts/ensure-env.js
   ```
4. Start:
   ```
   npm start
   ```
5. Browser: **http://localhost:5000**. Pehli baar Setup page aayega, Admin account banao, phir 2FA QR scan karo.

Ya seedha **start.bat** par double-click karo, ye sab khud karta hai.

## Local mein cloak link test

1. Domains page par `go.localhost` add karo.
2. Add Link: domain `go.localhost`, slug `offer1`, destination koi https URL.
3. Browser mein kholo: **http://go.localhost:5000/offer1**. Ye destination par redirect karega.

(Chrome mein `*.localhost` apne aap aapke computer par khulta hai.)

## Kaise kaam karta hai

- Jo hostname Domains mein add hai, us par sirf redirect chalta hai (302, no-store). Baaki hostname par dashboard.
- Visitor ke extra params (`?sub1=abc`) destination mein add hote hain. Jo param destination mein pehle se hai wo waisa hi rehta hai.
- Link off: link ka Fallback URL, warna Default fallback (Settings), warna "Link not found".
- Galat slug: Default fallback, warna "Link not found".
- Login: username + password, public register nahi. Pehla Admin `/setup` se, baaki users Admin banata hai.
- Roles: Admin (sab kuch), User (sirf links). Security ki poori detail: SECURITY.md
- Click stats ka din `TZ_OFFSET_MIN` se (330 = India time).

## Live server par

Poore steps DEPLOY.md mein hain (server setup, .env, nginx, Cloudflare, pm2, pehla login).
