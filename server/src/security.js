// Crypto helpers, request sanitizing, zod validation, audit logging and alerts
import crypto from 'node:crypto';
import { filterXSS } from 'xss';
import { Audit, Alert, User } from './models/index.js';
import { sendMail } from './mailer.js';

// ---------- hashing / encryption ----------

export const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
export const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('hex');

function encKey() {
  const k = process.env.ENCRYPTION_KEY || '';
  if (!/^[0-9a-f]{64}$/i.test(k)) throw new Error('ENCRYPTION_KEY must be 64 hex characters (see .env.example)');
  return Buffer.from(k, 'hex');
}

// AES-256-GCM, output "iv.tag.data" in hex
export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `${iv.toString('hex')}.${c.getAuthTag().toString('hex')}.${data.toString('hex')}`;
}

export function decrypt(blob) {
  const [iv, tag, data] = String(blob).split('.');
  const d = crypto.createDecipheriv('aes-256-gcm', encKey(), Buffer.from(iv, 'hex'));
  d.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([d.update(Buffer.from(data, 'hex')), d.final()]).toString('utf8');
}

// ---------- request helpers ----------

// Real visitor IP. Behind Cloudflare (BEHIND_CLOUDFLARE=true) every request comes from a Cloudflare IP,
// so the visitor IP is read from the CF-Connecting-IP header instead.
const IP_RE = /^[0-9a-fA-F:.]{3,45}$/;
export function realIp(req) {
  if (process.env.BEHIND_CLOUDFLARE === 'true') {
    const cf = String(req.headers['cf-connecting-ip'] || '').trim();
    if (IP_RE.test(cf)) return cf;
  }
  return req.ip || '';
}

// Is the visitor on https? (directly, via nginx X-Forwarded-Proto, or via Cloudflare)
export function isSecure(req) {
  if (req.secure) return true;
  if (process.env.BEHIND_CLOUDFLARE === 'true') {
    try {
      return JSON.parse(String(req.headers['cf-visitor'] || '{}')).scheme === 'https';
    } catch {
      return false;
    }
  }
  return false;
}

export function clientInfo(req) {
  return { ip: realIp(req), userAgent: String(req.headers['user-agent'] || '').slice(0, 300) };
}

// Removes MongoDB operator keys ($gt, $where...) and dotted keys from body / query / params (NoSQL injection)
function clean(v) {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      out[k] = clean(val);
    }
    return out;
  }
  return v;
}

export function sanitizeRequest(req, res, next) {
  if (req.body) req.body = clean(req.body);
  for (const k of Object.keys(req.query || {})) {
    if (k.startsWith('$') || k.includes('.')) delete req.query[k];
    else if (typeof req.query[k] === 'object') delete req.query[k]; // only plain strings allowed in query
  }
  next();
}

// Strips HTML from free text (names) so nothing can run as script anywhere it is shown (XSS)
export const plainText = (v) => filterXSS(String(v ?? ''), { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script', 'style'] }).trim();

// zod validation: replaces req.body with the parsed (clean) data or answers 400
export function validate(schema) {
  return (req, res, next) => {
    const r = schema.safeParse(req.body ?? {});
    if (!r.success) return res.status(400).json({ error: r.error.issues[0]?.message || 'Invalid input.' });
    req.body = r.data;
    next();
  };
}

// ---------- audit + alerts ----------

export async function audit(req, action, target = '', details = {}, actor = null) {
  try {
    const u = actor || req.user || null;
    await Audit.create({
      user: u ? u.id || u._id : null,
      username: u ? u.username : String(details.username || ''),
      action,
      target: String(target || ''),
      details,
      ...clientInfo(req),
    });
  } catch (e) {
    console.error('audit failed', e.message);
  }
}

// In-app alert for a user (+ email if SMTP is set up)
export async function alertUser(userId, type, message, info = {}) {
  try {
    await Alert.create({ user: userId, type, message, ip: info.ip, userAgent: info.userAgent });
    const u = await User.findById(userId).lean();
    if (u) await sendMail(`LinkPilot security alert: ${type.replace(/_/g, ' ')}`, `${message}\n\nUser: ${u.username}\nIP: ${info.ip || '-'}\nBrowser: ${info.userAgent || '-'}\nTime: ${new Date().toISOString()}`);
  } catch (e) {
    console.error('alert failed', e.message);
  }
}

// Same alert to every admin
export async function alertSuperAdmins(type, message, info = {}) {
  const admins = await User.find({ role: 'admin' }).select('_id').lean();
  for (const a of admins) await alertUser(a._id, type, message, info);
}
