import { useEffect, useState, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { Flash, StatusBadge, CopyButton } from '../components/Common.jsx';
import AddLinkModal from '../components/AddLinkModal.jsx';

export default function Links({ user }) {
  const location = useLocation();
  const [links, setLinks] = useState(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(location.state?.msg || null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async (search = '') => {
    try {
      setLinks(await api(`/links${search ? `?q=${encodeURIComponent(search)}` : ''}`));
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(id) {
    try {
      await api(`/links/${id}/toggle`, { method: 'POST' });
      setMsg({ type: 'ok', text: 'Status changed.' });
      load(q);
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }

  return (
    <>
      <h1>All Links</h1>
      <Flash msg={msg} />
      <div className="box">
        <form className="row" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); load(q); }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, slug, domain or destination" />
          <button className="btn" type="submit">Search</button>
          {q && <button className="btn light" type="button" onClick={() => { setQ(''); load(''); }}>Clear</button>}
          <button className="btn" type="button" onClick={() => setAdding(true)} style={{ marginLeft: 'auto' }}>+ Add Link</button>
        </form>
        <table>
          <thead>
            <tr><th>Name</th><th>Cloak link</th><th>Destination URL</th><th>Status</th><th>Clicks</th><th></th></tr>
          </thead>
          <tbody>
            {links === null && <tr><td colSpan="6" className="muted">Loading...</td></tr>}
            {links && links.length === 0 && <tr><td colSpan="6" className="muted">No links yet.</td></tr>}
            {links && links.map((l) => (
              <tr key={l.id}>
                <td><Link to={`/links/${l.id}`}>{l.name}</Link></td>
                <td><div className="row"><code>{l.cloakUrl}</code><CopyButton text={l.cloakUrl} /></div></td>
                <td className="url" title={l.destination}>{l.destination}</td>
                <td><StatusBadge active={l.active} /></td>
                <td>{l.clicks}</td>
                <td>
                  <div className="row">
                    <Link className="btn sm" to={`/links/${l.id}/edit`}>Edit</Link>
                    <button className="btn sm gray" onClick={() => toggle(l.id)}>{l.active ? 'Turn off' : 'Turn on'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AddLinkModal
        open={adding}
        user={user}
        onClose={() => setAdding(false)}
        onCreated={() => {
          setAdding(false);
          setMsg({ type: 'ok', text: 'Link created.' });
          load(q);
        }}
      />
    </>
  );
}
