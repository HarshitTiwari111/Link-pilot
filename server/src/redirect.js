// Cloak link redirects: runs for requests whose hostname is added in Domains
import { Domain, Link, Click } from './models/index.js';
import { SLUG_RE, dayOf, getSetting, withPassThrough } from './utils.js';

const NOT_FOUND = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Link not found</title>
<style>body{font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f4f6fb;color:#374151}</style></head>
<body><div style="text-align:center"><h1 style="font-size:22px">Link not found</h1><p>This link is not available.</p></div></body></html>`;

function go(res, url) {
  res.set('Cache-Control', 'no-store');
  return res.redirect(302, url);
}

export function cloakRedirect(limiter) {
  return async function (req, res, next) {
    try {
      const domain = await Domain.findOne({ hostname: req.hostname.toLowerCase() }).lean();
      if (!domain) return next(); // not a cloak domain: dashboard

      // flood protection per visitor IP on cloak links
      await new Promise((resolve) => {
        res.once('finish', resolve); // limiter answered 429
        limiter(req, res, resolve);
      });
      if (res.headersSent) return;

      const slug = req.path.replace(/^\/+|\/+$/g, '').toLowerCase();
      const link = slug && SLUG_RE.test(slug) ? await Link.findOne({ domain: domain._id, slug }).lean() : null;

      if (link && link.active) {
        // Visitor country comes from Cloudflare (CF-IPCountry header)
        const country = String(req.headers['cf-ipcountry'] || '').toUpperCase().slice(0, 2);
        const rule = link.countryRedirect && country ? (link.countryRules || []).find((r) => r.country === country) : null;
        const rawQuery = (req.originalUrl.split('?')[1] || '').slice(0, 2000);
        const target = withPassThrough(rule ? rule.url : link.destination, rawQuery);
        // Count the click in the background
        Promise.all([
          Click.create({ link: link._id, day: dayOf(Date.now()), country }),
          Link.updateOne({ _id: link._id }, { $inc: { clicks: 1 } }),
        ]).catch((e) => console.error('click log failed', e.message));
        return go(res, target);
      }

      // Link off or not found: link fallback, else default fallback, else "Link not found"
      const fallback = (link && link.fallback) || (await getSetting('default_fallback'));
      if (fallback) return go(res, fallback);
      res.status(404).set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).type('html').send(NOT_FOUND);
    } catch (e) {
      next(e);
    }
  };
}
