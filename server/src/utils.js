import { Setting } from './models/index.js';

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

// Login username: 3-32 small letters, numbers, dot, underscore or dash
export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
export const USERNAME_MSG = 'Username must be 3-32 characters: small letters, numbers, . _ or -';

// Real domains (go.example.com) or *.localhost for local testing (go.localhost)
const HOST_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,})$/;

export function cleanHostname(v) {
  return String(v || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split(':')[0];
}

export function isValidHostname(h) {
  return HOST_RE.test(h);
}

export function isHttpsUrl(v) {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname;
  } catch {
    return false;
  }
}

export function tzOffset() {
  const n = parseInt(process.env.TZ_OFFSET_MIN || '0', 10);
  return Number.isFinite(n) ? n : 0;
}

export function dayOf(ms) {
  return new Date(ms + tzOffset() * 60000).toISOString().slice(0, 10);
}

export function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayOf(Date.now() - i * 86400000));
  return out;
}

export async function getSetting(key) {
  const s = await Setting.findOne({ key }).lean();
  return s ? s.value : '';
}

export async function setSetting(key, value) {
  await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
}

// Adds the visitor's query params (raw query string, kept exactly as sent) to the destination;
// params already in the destination stay as they are
export function withPassThrough(destination, rawQuery) {
  const incoming = new URLSearchParams(rawQuery || '');
  if (![...incoming.keys()].length) return destination;
  const u = new URL(destination);
  const existing = new Set(u.searchParams.keys());
  for (const [k, v] of incoming) {
    if (existing.has(k)) continue;
    u.searchParams.append(k, v);
  }
  return u.toString();
}
