import mongoose from 'mongoose';

const { Schema, model } = mongoose;

export const ROLES = ['admin', 'user'];

const deviceSchema = new Schema(
  {
    hash: String, // sha256 of browser + IP
    ip: String,
    userAgent: String,
    firstSeen: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'user' },
    tokenVersion: { type: Number, default: 0 }, // bump = every access token of this user stops working
    // 2FA (TOTP). Secrets are stored encrypted (AES-256-GCM, ENCRYPTION_KEY)
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, default: '' },
    twoFactorPending: { type: String, default: '' },
    // Brute force protection
    failedLogins: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    knownDevices: { type: [deviceSchema], default: [] },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

// One row per logged-in device. Only a hash of the refresh token is stored.
const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true }, // all rotations of one login share a family
    ip: String,
    userAgent: String,
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 86400 }); // cleaned up a week after expiry

const auditSchema = new Schema({
  at: { type: Date, default: Date.now, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  username: { type: String, default: '' },
  action: { type: String, required: true, index: true },
  target: { type: String, default: '' },
  details: { type: Schema.Types.Mixed, default: {} },
  ip: String,
  userAgent: String,
});

const alertSchema = new Schema({
  at: { type: Date, default: Date.now },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true }, // new_device, failed_logins, locked, token_reuse, backup_failed
  message: { type: String, required: true },
  ip: String,
  userAgent: String,
  read: { type: Boolean, default: false },
});

const domainSchema = new Schema(
  {
    hostname: { type: String, required: true, unique: true, lowercase: true, trim: true },
  },
  { timestamps: true }
);

const linkSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    domain: { type: Schema.Types.ObjectId, ref: 'Domain', required: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    destination: { type: String, required: true },
    fallback: { type: String, default: '' },
    // Optional: send visitors from some countries to their own URL
    countryRedirect: { type: Boolean, default: false },
    countryRules: { type: [{ _id: false, country: String, url: String }], default: [] },
    active: { type: Boolean, default: true },
    clicks: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  },
  { timestamps: true }
);
linkSchema.index({ domain: 1, slug: 1 }, { unique: true });

const historySchema = new Schema(
  {
    link: { type: Schema.Types.ObjectId, ref: 'Link', required: true, index: true },
    oldDestination: String,
    newDestination: String,
    changedBy: String,
  },
  { timestamps: true }
);

const clickSchema = new Schema({
  link: { type: Schema.Types.ObjectId, ref: 'Link', required: true },
  day: { type: String, required: true }, // YYYY-MM-DD in TZ_OFFSET_MIN time
  country: { type: String, default: '' },
  at: { type: Date, default: Date.now },
});
clickSchema.index({ link: 1, day: 1 });
clickSchema.index({ day: 1 });

const settingSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: String, default: '' },
});

export const User = model('User', userSchema);
export const Session = model('Session', sessionSchema);
export const Audit = model('Audit', auditSchema);
export const Alert = model('Alert', alertSchema);
export const Domain = model('Domain', domainSchema);
export const Link = model('Link', linkSchema);
export const History = model('History', historySchema);
export const Click = model('Click', clickSchema);
export const Setting = model('Setting', settingSchema);
