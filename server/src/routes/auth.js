import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { User, Session, Alert } from '../models/index.js';
import { USERNAME_RE, USERNAME_MSG } from '../utils.js';
import { needs2FA } from '../roles.js';
import { validate, plainText, encrypt, decrypt, sha256, clientInfo, audit, alertUser, alertSuperAdmins } from '../security.js';
import {
  startSession, rotateRefresh, clearAuthCookies, revokeCurrent, setPending, pendingUser, requireAuth, currentSessionHash,
} from '../middleware/auth.js';

const r = Router();

export const BCRYPT_ROUNDS = 12;
const MAX_FAILS = 5;
const LOCK_MIN = 15;
authenticator.options = { window: 1 }; // accept the previous / next 30s code too (clock drift)

const usernameField = z.string().trim().toLowerCase().regex(USERNAME_RE, USERNAME_MSG);
const passwordField = z.string().min(8, 'Password must be at least 8 characters.').max(128, 'Password is too long.');
const codeField = z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digit code from your authenticator app.');

const publicUser = (u) => ({
  id: String(u._id || u.id),
  name: u.name,
  username: u.username,
  role: u.role,
  twoFactorEnabled: !!u.twoFactorEnabled,
});

// ---------- helpers ----------

// Last step of every login: device check + session cookies
async function finishLogin(req, res, user) {
  const info = clientInfo(req);
  const deviceHash = sha256(`${info.userAgent}|${info.ip}`);
  const known = user.knownDevices.find((d) => d.hash === deviceHash);
  if (known) {
    known.lastSeen = new Date();
  } else {
    if (user.knownDevices.length > 0) {
      await alertUser(user._id, 'new_device', `New device or location signed in to your account (${user.username}).`, info);
      if (user.role !== 'admin') await alertSuperAdmins('new_device', `${user.username} signed in from a new device or location.`, info);
    }
    user.knownDevices.push({ hash: deviceHash, ip: info.ip, userAgent: info.userAgent });
    if (user.knownDevices.length > 20) user.knownDevices = user.knownDevices.slice(-20);
  }
  user.failedLogins = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();
  await startSession(req, res, user);
  res.clearCookie('lp_2fa', { path: '/api/auth' });
  await audit(req, 'login', user.username, { newDevice: !known }, { id: user._id, username: user.username });
  res.json({ ok: true, user: publicUser(user) });
}

async function loginFailed(req, user, username) {
  const info = clientInfo(req);
  await audit(req, 'login_failed', username, { username }, null);
  if (!user) return;
  user.failedLogins += 1;
  if (user.failedLogins >= MAX_FAILS) {
    user.lockUntil = new Date(Date.now() + LOCK_MIN * 60000);
    user.failedLogins = 0;
    await alertUser(user._id, 'locked', `Too many wrong passwords. Account locked for ${LOCK_MIN} minutes.`, info);
    await alertSuperAdmins('failed_logins', `${user.username} was locked after ${MAX_FAILS} wrong passwords.`, info);
    await audit(req, 'account_locked', user.username, {}, null);
  }
  await user.save();
}

// ---------- routes ----------

r.get('/status', async (req, res) => {
  res.json({ needsSetup: (await User.countDocuments()) === 0 });
});

// First Admin. Works only while there are no users.
r.post(
  '/setup',
  validate(z.object({ name: z.string().trim().min(1, 'Name is required.').max(80), username: usernameField, password: passwordField })),
  async (req, res) => {
    if ((await User.countDocuments()) > 0) return res.status(403).json({ error: 'Setup already done' });
    const user = await User.create({
      name: plainText(req.body.name),
      username: req.body.username,
      role: 'admin',
      passwordHash: await bcrypt.hash(req.body.password, BCRYPT_ROUNDS),
    });
    await audit(req, 'setup', user.username, {}, { id: user._id, username: user.username });
    if (needs2FA(user)) {
      setPending(req, res, user);
      return res.json({ step: '2fa-setup' });
    }
    return finishLogin(req, res, user);
  }
);

r.post('/login', validate(z.object({ username: z.string().trim().toLowerCase().max(64), password: z.string().max(128) })), async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username });
  if (user && user.lockUntil && user.lockUntil > new Date()) {
    const mins = Math.ceil((user.lockUntil - Date.now()) / 60000);
    return res.status(423).json({ error: `Account locked. Try again in ${mins} minute${mins > 1 ? 's' : ''}.` });
  }
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    await loginFailed(req, user, username);
    return res.status(401).json({ error: 'Wrong username or password.' });
  }
  if (needs2FA(user)) {
    setPending(req, res, user);
    return res.json({ step: user.twoFactorEnabled ? '2fa-verify' : '2fa-setup' });
  }
  return finishLogin(req, res, user);
});

// QR code for first-time 2FA (during login, or from Security page when logged in)
async function twoFactorSetup(user, res) {
  const secret = authenticator.generateSecret();
  user.twoFactorPending = encrypt(secret);
  await user.save();
  const uri = authenticator.keyuri(user.username, 'LinkPilot', secret);
  res.json({ qr: await QRCode.toDataURL(uri), secret });
}

r.get('/2fa/setup', async (req, res) => {
  const user = await pendingUser(req);
  if (!user) return res.status(401).json({ error: 'Login again.' });
  if (user.twoFactorEnabled) return res.status(400).json({ error: '2FA is already on.' });
  return twoFactorSetup(user, res);
});

r.post('/2fa/verify', validate(z.object({ code: codeField })), async (req, res) => {
  const user = await pendingUser(req);
  if (!user) return res.status(401).json({ error: 'Login again.' });
  if (user.lockUntil && user.lockUntil > new Date()) return res.status(423).json({ error: 'Account locked. Try again later.' });
  const settingUp = !user.twoFactorEnabled;
  const secretBlob = settingUp ? user.twoFactorPending : user.twoFactorSecret;
  if (!secretBlob) return res.status(400).json({ error: 'Start 2FA setup again.' });
  if (!authenticator.verify({ token: req.body.code, secret: decrypt(secretBlob) })) {
    await loginFailed(req, user, user.username);
    return res.status(401).json({ error: 'Wrong code. Try again.' });
  }
  if (settingUp) {
    user.twoFactorEnabled = true;
    user.twoFactorSecret = user.twoFactorPending;
    user.twoFactorPending = '';
    await audit(req, '2fa_enabled', user.username, {}, { id: user._id, username: user.username });
  }
  return finishLogin(req, res, user);
});

r.post('/refresh', async (req, res) => {
  const result = await rotateRefresh(req, res);
  if (result.error) {
    if (result.reused) {
      await alertUser(result.userId, 'token_reuse', 'An old login token was used again. All sessions of that login were closed. Change your password if this was not you.', clientInfo(req));
    }
    if (result.error !== 'Already refreshed') clearAuthCookies(req, res);
    return res.status(401).json({ error: result.error });
  }
  res.json({ ok: true, user: publicUser(result.user) });
});

r.post('/logout', async (req, res) => {
  await revokeCurrent(req);
  clearAuthCookies(req, res);
  await audit(req, 'logout', '', {});
  res.json({ ok: true });
});

r.get('/me', requireAuth, async (req, res) => {
  const unread = await Alert.countDocuments({ user: req.user.id, read: false });
  res.json({ ...req.user, unreadAlerts: unread });
});

// ---------- my security (sessions, alerts, optional 2FA) ----------

r.get('/sessions', requireAuth, async (req, res) => {
  const current = await currentSessionHash(req);
  const list = await Session.find({ user: req.user.id, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 }).lean();
  res.json(list.map((s) => ({ id: String(s._id), ip: s.ip, userAgent: s.userAgent, createdAt: s.createdAt, current: s.tokenHash === current })));
});

r.delete('/sessions/:id', requireAuth, async (req, res) => {
  await Session.updateOne({ _id: req.params.id, user: req.user.id }, { $set: { revokedAt: new Date() } }).catch(() => {});
  await audit(req, 'session_revoked', req.params.id, {});
  res.json({ ok: true });
});

// Log out every other device: other refresh tokens revoked, all old access tokens stop working
r.post('/sessions/revoke-others', requireAuth, async (req, res) => {
  const current = await currentSessionHash(req);
  await Session.updateMany({ user: req.user.id, revokedAt: null, tokenHash: { $ne: current } }, { $set: { revokedAt: new Date() } });
  const user = await User.findById(req.user.id);
  user.tokenVersion += 1;
  await user.save();
  await startSession(req, res, user); // fresh tokens for this device
  await revokeCurrent(req);
  await audit(req, 'sessions_revoked_others', '', {});
  res.json({ ok: true });
});

r.get('/alerts', requireAuth, async (req, res) => {
  const list = await Alert.find({ user: req.user.id }).sort({ at: -1 }).limit(100).lean();
  res.json(list.map((a) => ({ id: String(a._id), at: a.at, type: a.type, message: a.message, ip: a.ip, userAgent: a.userAgent, read: a.read })));
});

r.post('/alerts/read', requireAuth, async (req, res) => {
  await Alert.updateMany({ user: req.user.id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
});

// Optional 2FA for users (admins already must have it)
r.get('/2fa/my-setup', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (user.twoFactorEnabled) return res.status(400).json({ error: '2FA is already on.' });
  return twoFactorSetup(user, res);
});

r.post('/2fa/my-enable', requireAuth, validate(z.object({ code: codeField })), async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user.twoFactorPending) return res.status(400).json({ error: 'Start 2FA setup again.' });
  if (!authenticator.verify({ token: req.body.code, secret: decrypt(user.twoFactorPending) })) return res.status(400).json({ error: 'Wrong code. Try again.' });
  user.twoFactorEnabled = true;
  user.twoFactorSecret = user.twoFactorPending;
  user.twoFactorPending = '';
  await user.save();
  await audit(req, '2fa_enabled', user.username, {});
  res.json({ ok: true });
});

export default r;
