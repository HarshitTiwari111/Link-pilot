import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

import { cloakRedirect } from './redirect.js';
import { requireAuth, sameOrigin } from './middleware/auth.js';
import { sanitizeRequest, alertSuperAdmins, realIp, isSecure } from './security.js';
import { scheduleBackups } from './backup.js';
import authRoutes from './routes/auth.js';
import linkRoutes from './routes/links.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0'; // 127.0.0.1 on a live server behind nginx
const PROD = process.env.NODE_ENV === 'production';
const LOG_DIR = path.resolve(__dirname, '../logs');

// ---------- required secrets ----------
for (const key of ['JWT_ACCESS_SECRET', 'ENCRYPTION_KEY', 'MONGODB_URI']) {
  if (!process.env[key]) {
    console.error(`${key} is missing in server/.env. Run: node scripts/ensure-env.js (start.bat does this).`);
    process.exit(1);
  }
}
if (!/^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_KEY)) {
  console.error('ENCRYPTION_KEY must be 64 hex characters.');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 'loopback'); // real client IP from nginx / local proxy only
app.disable('x-powered-by');

// ---------- HTTPS (live server) ----------
if (PROD) {
  app.use((req, res, next) => {
    if (isSecure(req) || req.path === '/api/health') return next(); // health check works over plain http for monitors
    return res.redirect(301, `https://${req.hostname}${req.originalUrl}`);
  });
}

// Rate limits count per real visitor IP (Cloudflare aware)
const byIp = (req) => ipKeyGenerator(realIp(req));

// ---------- security headers ----------
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'img-src': ["'self'", 'data:'], // 2FA QR code is a data: image
        'upgrade-insecure-requests': PROD ? [] : null,
      },
    },
    hsts: PROD ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'no-referrer' },
  })
);

// ---------- 1. Cloak domains: redirect only ----------
const redirectLimiter = rateLimit({ windowMs: 60000, limit: 300, keyGenerator: byIp, standardHeaders: 'draft-8', legacyHeaders: false });
app.use(cloakRedirect(redirectLimiter));

// ---------- 2. Dashboard API ----------
const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(
  '/api',
  cors({
    origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
    credentials: true,
  })
);
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());
app.use(sanitizeRequest);

const apiLimiter = rateLimit({ windowMs: 15 * 60000, limit: 600, keyGenerator: byIp, standardHeaders: 'draft-8', legacyHeaders: false });
const loginLimiter = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  keyGenerator: byIp,
  skipSuccessfulRequests: true, // only wrong tries count
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
});

app.use('/api', apiLimiter, sameOrigin, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Monitoring: is the app and database up?
app.get('/api/health', (req, res) => {
  const db = mongoose.connection.readyState === 1;
  res.status(db ? 200 : 503).json({ ok: db, db: db ? 'up' : 'down', uptime: Math.round(process.uptime()) });
});

app.use(['/api/auth/login', '/api/auth/setup', '/api/auth/2fa/verify'], loginLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/links', requireAuth, linkRoutes);
app.use('/api', requireAuth, adminRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));

// ---------- 3. React app ----------
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false }));
  app.get('*', (req, res) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('/', (req, res) => res.send('React build not found. Run "npm run build" in the project folder.'));
}

// ---------- errors: logged to logs/error.log, never shown to the user ----------
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  console.error(err);
  fs.mkdir(LOG_DIR, { recursive: true }, () =>
    fs.appendFile(path.join(LOG_DIR, 'error.log'), `${new Date().toISOString()} ${req.method} ${req.originalUrl}\n${err.stack}\n\n`, () => {})
  );
  res.status(500).json({ error: 'Server error' });
});
process.on('unhandledRejection', (e) => console.error('Unhandled:', e));

// ---------- one-time data updates for older versions ----------
async function upgradeData() {
  const users = mongoose.connection.collection('users');
  // email login -> username login
  await users.dropIndex('email_1').catch(() => {});
  for (const u of await users.find({ username: { $exists: false } }).toArray()) {
    const base = String(u.email || 'user').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'user';
    let name = base.length >= 3 ? base : `${base}user`;
    let n = 1;
    while (await users.findOne({ username: name })) name = `${base}${++n}`;
    await users.updateOne({ _id: u._id }, { $set: { username: name }, $unset: { email: '' } });
    console.log(`Old account moved to username: ${name}`);
  }
  // only two roles: superadmin -> admin, manager / employee -> user
  await users.updateMany({ role: 'superadmin' }, { $set: { role: 'admin' } });
  await users.updateMany({ role: { $in: ['manager', 'employee'] } }, { $set: { role: 'user' } });
}

// Warnings printed when NODE_ENV=production and something is still in local-test mode
async function liveChecks() {
  const warn = (m) => console.warn(`[LIVE WARNING] ${m}`);
  if (process.env.REQUIRE_ADMIN_2FA === 'false') warn('REQUIRE_ADMIN_2FA=false. Set it to true so every admin must use 2FA.');
  if (fs.existsSync(path.resolve(__dirname, '../scripts/local-login.mjs'))) warn('server/scripts/local-login.mjs exists. Delete it on the live server.');
  const { User } = await import('./models/index.js');
  const bcrypt = (await import('bcryptjs')).default;
  for (const u of await User.find({ role: 'admin' }).lean()) {
    if (await bcrypt.compare('Admin@12345', u.passwordHash)) warn(`Admin "${u.username}" still uses the local test password Admin@12345. Change it now.`);
  }
}

mongoose
  .connect(process.env.MONGODB_URI)
  .then(upgradeData)
  .then(() => {
    app.listen(PORT, HOST, () => console.log(`LinkPilot running on http://localhost:${PORT}`));
    if (PROD) liveChecks();
    scheduleBackups((e) => alertSuperAdmins('backup_failed', `Automatic backup failed: ${e.message}`));
  })
  .catch((e) => {
    console.error('MongoDB connection failed:', e.message);
    process.exit(1);
  });
