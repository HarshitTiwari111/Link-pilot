// Dashboard, Domains, Users, Settings, Audit logs, Backups
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Domain, Link, User, Click, Session, Audit } from '../models/index.js';
import { requirePerm, can, assignableRoles, canManageUser } from '../roles.js';
import { cleanHostname, isValidHostname, isHttpsUrl, lastDays, getSetting, setSetting, USERNAME_RE, USERNAME_MSG } from '../utils.js';
import { validate, plainText, audit } from '../security.js';
import { listBackups, runBackup } from '../backup.js';
import { BCRYPT_ROUNDS } from './auth.js';

const r = Router();
const isId = (v) => mongoose.isValidObjectId(v);
const passwordField = z.string().min(8, 'Password must be at least 8 characters.').max(128, 'Password is too long.');
const roleField = z.enum(['admin', 'user'], { errorMap: () => ({ message: 'Pick a valid role.' }) });

// ---------- dashboard ----------
r.get('/dashboard', async (req, res) => {
  const days = lastDays(7);
  const today = days[days.length - 1];
  const own = can(req.user, 'links:all') ? {} : { createdBy: new mongoose.Types.ObjectId(req.user.id) };
  let clickMatch = {};
  if (own.createdBy) {
    const ids = (await Link.find(own).select('_id').lean()).map((l) => l._id);
    clickMatch = { link: { $in: ids } };
  }
  const [total, active, todayClicks, byDay] = await Promise.all([
    Link.countDocuments(own),
    Link.countDocuments({ ...own, active: true }),
    Click.countDocuments({ ...clickMatch, day: today }),
    Click.aggregate([{ $match: { ...clickMatch, day: { $gte: days[0] } } }, { $group: { _id: '$day', n: { $sum: 1 } } }]),
  ]);
  const map = Object.fromEntries(byDay.map((d) => [d._id, d.n]));
  res.json({ total, active, todayClicks, days: days.map((d) => ({ day: d, clicks: map[d] || 0 })) });
});

// ---------- domains (list for everyone, add for admin+) ----------
r.get('/domains', async (req, res) => {
  const domains = await Domain.find().sort({ hostname: 1 }).lean();
  const counts = await Link.aggregate([{ $group: { _id: '$domain', n: { $sum: 1 } } }]);
  const cmap = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json(domains.map((d) => ({ id: String(d._id), hostname: d.hostname, links: cmap[String(d._id)] || 0, createdAt: d.createdAt })));
});

r.post('/domains', requirePerm('domains:manage'), validate(z.object({ hostname: z.string().max(260) })), async (req, res) => {
  const host = cleanHostname(req.body.hostname);
  if (!isValidHostname(host)) return res.status(400).json({ error: 'Enter a valid domain like go.example.com' });
  if (await Domain.exists({ hostname: host })) return res.status(400).json({ error: 'This domain is already added.' });
  await Domain.create({ hostname: host });
  await audit(req, 'domain_added', host);
  res.json({ ok: true, hostname: host });
});

// ---------- users ----------
r.get('/users', requirePerm('users:manage'), async (req, res) => {
  const users = await User.find().sort({ _id: 1 }).lean();
  res.json({
    assignableRoles: assignableRoles(req.user),
    users: users.map((u) => ({
      id: String(u._id),
      name: u.name,
      username: u.username,
      role: u.role,
      twoFactorEnabled: u.twoFactorEnabled,
      locked: !!(u.lockUntil && u.lockUntil > new Date()),
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      canManage: canManageUser(req.user, u),
    })),
  });
});

r.post(
  '/users',
  requirePerm('users:manage'),
  validate(z.object({
    name: z.string().trim().min(1, 'Name is required.').max(80),
    username: z.string().trim().toLowerCase().regex(USERNAME_RE, USERNAME_MSG),
    password: passwordField,
    role: roleField,
  })),
  async (req, res) => {
    const v = req.body;
    if (!assignableRoles(req.user).includes(v.role)) return res.status(403).json({ error: 'You cannot create a user with this role.' });
    if (await User.exists({ username: v.username })) return res.status(400).json({ error: 'This username is already taken.' });
    await User.create({ name: plainText(v.name), username: v.username, role: v.role, passwordHash: await bcrypt.hash(v.password, BCRYPT_ROUNDS) });
    await audit(req, 'user_created', v.username, { role: v.role });
    res.json({ ok: true });
  }
);

async function manageable(req, res) {
  if (!isId(req.params.id)) {
    res.status(404).json({ error: 'User not found' });
    return null;
  }
  const u = await User.findById(req.params.id);
  if (!u) {
    res.status(404).json({ error: 'User not found' });
    return null;
  }
  if (!canManageUser(req.user, u)) {
    res.status(403).json({ error: 'You cannot change this user.' });
    return null;
  }
  return u;
}

async function endAllSessions(u) {
  u.tokenVersion += 1;
  await Session.updateMany({ user: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

r.put('/users/:id', requirePerm('users:manage'), validate(z.object({ role: roleField.optional(), password: passwordField.optional() })), async (req, res) => {
  const u = await manageable(req, res);
  if (!u) return;
  if (req.body.role) {
    if (!assignableRoles(req.user).includes(req.body.role)) return res.status(403).json({ error: 'You cannot give this role.' });
    const from = u.role;
    u.role = req.body.role;
    await endAllSessions(u); // new role applies right away
    await audit(req, 'user_role_changed', u.username, { from, to: u.role });
  }
  if (req.body.password) {
    u.passwordHash = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS);
    await endAllSessions(u);
    await audit(req, 'user_password_reset', u.username);
  }
  await u.save();
  res.json({ ok: true });
});

r.post('/users/:id/unlock', requirePerm('users:manage'), async (req, res) => {
  const u = await manageable(req, res);
  if (!u) return;
  u.lockUntil = null;
  u.failedLogins = 0;
  await u.save();
  await audit(req, 'user_unlocked', u.username);
  res.json({ ok: true });
});

// Lost phone: user sets up 2FA again at next login
r.post('/users/:id/reset-2fa', requirePerm('users:manage'), async (req, res) => {
  const u = await manageable(req, res);
  if (!u) return;
  u.twoFactorEnabled = false;
  u.twoFactorSecret = '';
  u.twoFactorPending = '';
  await endAllSessions(u);
  await u.save();
  await audit(req, 'user_2fa_reset', u.username);
  res.json({ ok: true });
});

r.delete('/users/:id', requirePerm('users:manage'), async (req, res) => {
  const u = await manageable(req, res);
  if (!u) return;
  await Session.updateMany({ user: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await User.deleteOne({ _id: u._id });
  await audit(req, 'user_removed', u.username, { role: u.role });
  res.json({ ok: true });
});

// ---------- settings ----------
r.get('/settings', async (req, res) => {
  res.json({ defaultFallback: await getSetting('default_fallback') });
});

r.post('/settings/password', validate(z.object({ current: z.string().max(128), next: passwordField })), async (req, res) => {
  const u = await User.findById(req.user.id);
  if (!(await bcrypt.compare(req.body.current, u.passwordHash))) {
    await audit(req, 'password_change_failed', u.username);
    return res.status(400).json({ error: 'Current password is wrong.' });
  }
  u.passwordHash = await bcrypt.hash(req.body.next, BCRYPT_ROUNDS);
  await endAllSessions(u); // log out everywhere, user signs in again
  await u.save();
  await audit(req, 'password_changed', u.username);
  res.json({ ok: true, loggedOut: true });
});

r.post(
  '/settings/fallback',
  requirePerm('settings:manage'),
  validate(z.object({ defaultFallback: z.union([z.literal(''), z.string().trim().max(2048).refine(isHttpsUrl, 'Default fallback must be a full https:// URL.')]) })),
  async (req, res) => {
    await setSetting('default_fallback', req.body.defaultFallback);
    await audit(req, 'default_fallback_changed', '', { value: req.body.defaultFallback });
    res.json({ ok: true });
  }
);

// ---------- audit logs ----------
r.get('/audit', requirePerm('audit:view'), async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 50;
  const filter = {};
  if (req.query.action) filter.action = String(req.query.action).slice(0, 60);
  if (req.query.user) filter.username = String(req.query.user).toLowerCase().slice(0, 64);
  const [rows, total, actions] = await Promise.all([
    Audit.find(filter).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Audit.countDocuments(filter),
    Audit.distinct('action'),
  ]);
  res.json({
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
    actions: actions.sort(),
    rows: rows.map((a) => ({ id: String(a._id), at: a.at, username: a.username, action: a.action, target: a.target, details: a.details, ip: a.ip })),
  });
});

// ---------- backups (admin) ----------
r.get('/backups', async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'You do not have access to this.' });
  res.json(await listBackups());
});

r.post('/backups', async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'You do not have access to this.' });
  const name = await runBackup();
  await audit(req, 'backup_created', name);
  res.json({ ok: true, name });
});

export default r;
