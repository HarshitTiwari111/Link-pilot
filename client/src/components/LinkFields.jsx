// Shared link form fields (Add Link popup and Edit Link page)
import { COUNTRIES } from '../countries.js';

export const EMPTY_LINK = { name: '', domainId: '', slug: '', destination: '', fallback: '', active: true, countryRedirect: false, countryRules: [] };

function CountryRules({ f, setF }) {
  const rules = f.countryRules || [];
  const update = (i, k, v) => setF({ ...f, countryRules: rules.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const used = new Set(rules.map((r) => r.country));
  return (
    <div className="country-box">
      {rules.map((r, i) => (
        <div className="country-row" key={i}>
          <select value={r.country} onChange={(e) => update(i, 'country', e.target.value)} required aria-label="Country">
            <option value="">Select country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code} disabled={used.has(c.code) && c.code !== r.country}>{c.name} ({c.code})</option>
            ))}
          </select>
          <input type="url" value={r.url} onChange={(e) => update(i, 'url', e.target.value)} placeholder="https://..." required aria-label="Destination for this country" />
          <button type="button" className="country-del" onClick={() => setF({ ...f, countryRules: rules.filter((_, j) => j !== i) })} aria-label="Remove rule">×</button>
        </div>
      ))}
      <button type="button" className="btn sm light" onClick={() => setF({ ...f, countryRules: [...rules, { country: '', url: '' }] })}>+ Add country</button>
      <div className="hint">Visitors from these countries go to their own URL. Everyone else goes to the Destination URL above. Works when the cloak domain is on Cloudflare.</div>
    </div>
  );
}

export default function LinkFields({ f, setF, domains, autoFocus }) {
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <>
      <label>Name</label>
      <input type="text" value={f.name} onChange={set('name')} required placeholder="Waterdrop - abc.com blog" autoFocus={autoFocus} />
      <div className="hint">Only for you, to remember which website this link is on.</div>

      <label>Domain</label>
      <select value={f.domainId} onChange={set('domainId')} required>
        {(domains || []).map((d) => <option key={d.id} value={d.id}>{d.hostname}</option>)}
      </select>

      <label>Slug</label>
      <input type="text" value={f.slug} onChange={set('slug')} required placeholder="offer1" />
      <div className="hint">Small letters, numbers and - only. Link will be https://domain/slug</div>

      <label>Destination URL</label>
      <input type="url" value={f.destination} onChange={set('destination')} required placeholder="https://..." />
      <div className="hint">Any https URL (TrackHive, network link, landing page...)</div>

      <label>Fallback URL (optional)</label>
      <input type="url" value={f.fallback} onChange={set('fallback')} placeholder="https://..." />
      <div className="hint">Used when this link is turned off.</div>

      <label className="check">
        <input
          type="checkbox"
          checked={!!f.countryRedirect}
          onChange={(e) => setF({ ...f, countryRedirect: e.target.checked, countryRules: e.target.checked && !(f.countryRules || []).length ? [{ country: '', url: '' }] : f.countryRules || [] })}
        />{' '}
        Country wise redirect (optional)
      </label>
      {f.countryRedirect && <CountryRules f={f} setF={setF} />}

      <label className="check"><input type="checkbox" checked={f.active} onChange={set('active')} /> Link is on</label>
    </>
  );
}
