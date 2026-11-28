import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Link, Domain, History, Click } from '../models/index.js';
import { SLUG_RE, isHttpsUrl, lastDays } from '../utils.js';
import { can } from '../roles.js';
import { validate, plainText, audit } from '../security.js';

const r = Router();
const isId = (v) => mongoose.isValidObjectId(v);
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Roles without links:all only see / change links they created (both roles have it now)
function scope(req) {
  return can(req.user, 'links:all') ? {} : { createdBy: req.user.id };
}

const httpsUrl = (msg) => z.string().trim().max(2048, 'URL is too long.').refine(isHttpsUrl, msg);

const linkSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120, 'Name is too long.'),
  domainId: z.string().refine(isId, 'Please pick a domain.'),
  slug: z.string().trim().toLowerCase().regex(SLUG_RE, 'Slug can have only small letters, numbers and - (max 64).'),
  destination: httpsUrl('Destination must be a full https:// URL.'),
  fallback: z.union([z.literal(''), httpsUrl('Fallback must be a full https:// URL.')]).optional().default(''),
  active: z.boolean().optional().default(true),
  countryRedirect: z.boolean().optional().default(false),
  countryRules: z
    .array(z.object({
      country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Pick a country for every rule.'),
      url: httpsUrl('Every country rule needs a full https:// URL.'),
    }))
    .max(100, 'Too many country rules.')
    .optional()
    .default([])
    .refine((rules) => new Set(rules.map((r) => r.country)).size === rules.length, 'Each country can be used only once.'),
}).refine((v) => !v.countryRedirect || v.countryRules.length > 0, 'Add at least one country rule, or turn country redirect off.');

function shape(l) {
  const host = l.domain?.hostname || '';
  return {
    id: String(l._id),
    name: l.name,
    domainId: l.domain?._id ? String(l.domain._id) : String(l.domain),
    hostname: host,
    slug: l.slug,
    // Local test domains (go.localhost) open on http + the server port; real domains on https
    cloakUrl: !host ? '' : host.endsWith('localhost') ? `http://${host}:${process.env.PORT || 5000}/${l.slug}` : `https://${host}/${l.slug}`,
    destination: l.destination,
    fallback: l.fallback,
    countryRedirect: !!l.countryRedirect,
    countryRules: (l.countryRules || []).map((r) => ({ country: r.country, url: r.url })),
    active: l.active,
    clicks: l.clicks,
    createdBy: l.createdBy?.username || '',
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  };
}

async function checkDomainAndSlug(v, ignoreId) {
  if (!(await Domain.exists({ _id: v.domainId }))) return 'Please pick a domain.';
  const dup = await Link.findOne({ domain: v.domainId, slug: v.slug, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) }).lean();
  if (dup) return 'This slug is already used on this domain.';
  return null;
}

async function findScoped(req) {
  if (!isId(req.params.id)) return null;
  return Link.findOne({ _id: req.params.id, ...scope(req) });
}

// All links (with search)
r.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  let filter = scope(req);
  if (q) {
    const re = new RegExp(escRe(q), 'i');
    const domains = await Domain.find({ hostname: re }).select('_id').lean();
    filter = { ...filter, $or: [{ name: re }, { slug: re }, { destination: re }, { domain: { $in: domains.map((d) => d._id) } }] };
  }
  const links = await Link.find(filter).populate('domain').populate('createdBy', 'username').sort({ _id: -1 }).lean();
  res.json(links.map(shape));
});

r.post('/', validate(linkSchema), async (req, res) => {
  const v = req.body;
  const err = await checkDomainAndSlug(v);
  if (err) return res.status(400).json({ error: err });
  const link = await Link.create({
    name: plainText(v.name), domain: v.domainId, slug: v.slug, destination: v.destination, fallback: v.fallback, active: v.active, countryRedirect: v.countryRedirect, countryRules: v.countryRedirect ? v.countryRules : [], createdBy: req.user.id,
  });
  await audit(req, 'link_created', link.slug, { name: link.name, destination: link.destination });
  res.json({ id: String(link._id) });
});

r.get('/:id', async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Link not found' });
  const l = await Link.findOne({ _id: req.params.id, ...scope(req) }).populate('domain').populate('createdBy', 'username').lean();
  if (!l) return res.status(404).json({ error: 'Link not found' });
  res.json(shape(l));
});

r.put('/:id', validate(linkSchema), async (req, res) => {
  const link = await findScoped(req);
  if (!link) return res.status(404).json({ error: 'Link not found' });
  const v = req.body;
  const err = await checkDomainAndSlug(v, link._id);
  if (err) return res.status(400).json({ error: err });
  const old = link.destination;
  Object.assign(link, { name: plainText(v.name), domain: v.domainId, slug: v.slug, destination: v.destination, fallback: v.fallback, active: v.active, countryRedirect: v.countryRedirect, countryRules: v.countryRedirect ? v.countryRules : [] });
  await link.save();
  if (old !== v.destination) {
    await History.create({ link: link._id, oldDestination: old, newDestination: v.destination, changedBy: req.user.username });
  }
  await audit(req, 'link_updated', link.slug, { destinationChanged: old !== v.destination, from: old, to: v.destination });
  res.json({ ok: true });
});

r.post('/:id/toggle', async (req, res) => {
  const link = await findScoped(req);
  if (!link) return res.status(404).json({ error: 'Link not found' });
  link.active = !link.active;
  await link.save();
  await audit(req, link.active ? 'link_turned_on' : 'link_turned_off', link.slug, {});
  res.json({ active: link.active });
});

// Clicks by day (30 days), by country, and destination history
r.get('/:id/stats', async (req, res) => {
  const link = await findScoped(req);
  if (!link) return res.status(404).json({ error: 'Link not found' });
  const id = link._id;
  const days = lastDays(30);
  const byDay = await Click.aggregate([{ $match: { link: id, day: { $gte: days[0] } } }, { $group: { _id: '$day', n: { $sum: 1 } } }]);
  const map = Object.fromEntries(byDay.map((d) => [d._id, d.n]));
  const byCountry = await Click.aggregate([
    { $match: { link: id } },
    { $group: { _id: '$country', n: { $sum: 1 } } },
    { $sort: { n: -1 } },
    { $limit: 20 },
  ]);
  const history = await History.find({ link: id }).sort({ _id: -1 }).lean();
  res.json({
    days: days.map((d) => ({ day: d, clicks: map[d] || 0 })),
    countries: byCountry.map((c) => ({ country: c._id || 'Unknown', clicks: c.n })),
    history: history.map((h) => ({ at: h.createdAt, oldDestination: h.oldDestination, newDestination: h.newDestination, by: h.changedBy })),
  });
});

export default r;
