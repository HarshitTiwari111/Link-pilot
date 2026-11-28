// JWT access token (short) + refresh token (long, rotated, stored hashed) in HttpOnly cookies
import jwt from 'jsonwebtoken';
import { User, Session } from '../models/index.js';
import { sha256, randomToken, clientInfo } from '../security.js';

const ACCESS_COOKIE = 'lp_at';
const REFRESH_COOKIE = 'lp_rt';
const PENDING_COOKIE = 'lp_2fa';
const ACCESS_MIN = 15;
const REFRESH_DAYS = 7;

function isHttps(req) {
  return req.secure || process.env.NODE_ENV === 'production';
}

function baseCookie(req) {
  return { httpOnly: true, secure: isHttps(req), sameSite: 'strict' };
}

// ---------- access token ----------

function setAccessCookie(req, res, user) {
  const token = jwt.sign({ id: String(user._id), v: user.tokenVersion, role: user.role }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: `${ACCESS_MIN}m`,
  });
  res.cookie(ACCESS_COOKIE, token, { ...baseCookie(req), path: '/', maxAge: ACCESS_MIN * 60000 });
}

// ---------- refresh token / sessions ----------

async function createRefresh(req, res, user, family = randomToken(16)) {
  const raw = randomToken();
  const { ip, userAgent } = clientInfo(req);
  const session = await Session.create({
    user: user._id,
    tokenHash: sha256(raw),
    family,
    ip,
    userAgent,
    expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400000),
  });
  res.cookie(REFRESH_COOKIE, raw, { ...baseCookie(req), path: '/api/auth', maxAge: REFRESH_DAYS * 86400000 });
  return session;
}

export async function startSession(req, res, user) {
  setAccessCookie(req, res, user);
  return createRefresh(req, res, user);
}

export function clearAuthCookies(req, res) {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie(req), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(req), path: '/api/auth' });
  res.clearCookie(PENDING_COOKIE, { ...baseCookie(req), path: '/api/auth' });
}

// Returns { user, session } or { error, reused }
export async function rotateRefresh(req, res) {
  const raw = req.cookies[REFRESH_COOKIE];
  if (!raw) return { error: 'No session' };
  const session = await Session.findOne({ tokenHash: sha256(raw) });
  if (!session) return { error: 'No session' };
  if (session.revokedAt) {
    // Two tabs refreshing at the same moment: not an attack, just answer "try again"
    if (Date.now() - session.revokedAt.getTime() < 10000) return { error: 'Already refreshed' };
    // A used / revoked refresh token came back later: possible theft. Close every session of this login family.
    await Session.updateMany({ family: session.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
    return { error: 'Session ended', reused: true, userId: session.user };
  }
  if (session.expiresAt < new Date()) return { error: 'Session expired' };
  const user = await User.findById(session.user);
  if (!user) return { error: 'No session' };
  session.revokedAt = new Date();
  await session.save();
  setAccessCookie(req, res, user);
  const next = await createRefresh(req, res, user, session.family);
  return { user, session: next };
}

export async function currentSessionHash(req) {
  const raw = req.cookies[REFRESH_COOKIE];
  return raw ? sha256(raw) : null;
}

export async function revokeCurrent(req) {
  const h = await currentSessionHash(req);
  if (h) await Session.updateOne({ tokenHash: h, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

// ---------- 2FA pending step (between password and code) ----------

export function setPending(req, res, user) {
  const token = jwt.sign({ id: String(user._id), purpose: '2fa' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
  res.cookie(PENDING_COOKIE, token, { ...baseCookie(req), path: '/api/auth', maxAge: 5 * 60000 });
}

export async function pendingUser(req) {
  try {
    const data = jwt.verify(req.cookies[PENDING_COOKIE] || '', process.env.JWT_ACCESS_SECRET);
    if (data.purpose !== '2fa') return null;
    return await User.findById(data.id);
  } catch {
    return null;
  }
}

// ---------- guards ----------

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[ACCESS_COOKIE];
    if (!token) return res.status(401).json({ error: 'Not logged in' });
    const data = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const user = await User.findById(data.id).lean();
    if (!user || user.tokenVersion !== data.v) return res.status(401).json({ error: 'Not logged in' });
    req.user = { id: String(user._id), name: user.name, username: user.username, role: user.role, twoFactorEnabled: user.twoFactorEnabled };
    next();
  } catch {
    return res.status(401).json({ error: 'Not logged in' });
  }
}

// Blocks state-changing requests coming from other websites (CSRF), on top of SameSite=strict cookies
export function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  const allowed = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  try {
    if (new URL(origin).host === req.headers.host || allowed.includes(origin)) return next();
  } catch {
    /* fall through */
  }
  return res.status(403).json({ error: 'Forbidden' });
}
