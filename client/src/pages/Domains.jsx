import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { Flash, fmtDate } from '../components/Common.jsx';

export default function Domains() {
  const [list, setList] = useState(null);
  const [host, setHost] = useState('');
  const [msg, setMsg] = useState(null);

  const load = useCallback(() => api('/domains').then(setList).catch((e) => setMsg({ type: 'err', text: e.message })), []);
  useEffect(() => { load(); }, [load]);

  async function add(e) {
    e.preventDefault();
    try {
      const r = await api('/domains', { method: 'POST', body: { hostname: host } });
      setMsg({ type: 'ok', text: `${r.hostname} added. Now point this domain to the LinkPilot server.` });
      setHost('');
      load();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }

  return (
    <>
      <h1>Domains</h1>
      <Flash msg={msg} />
      <div className="box">
        <h2>Add domain</h2>
        <form className="row" onSubmit={add}>
          <input type="text" value={host} onChange={(e) => setHost(e.target.value)} placeholder="go.example.com" required />
          <button className="btn" type="submit">Add</button>
        </form>
        <div className="hint">The domain's DNS must point to the server where LinkPilot runs.</div>
      </div>
      <div className="box">
        <table>
          <thead><tr><th>Domain</th><th>Links</th><th>Added</th></tr></thead>
          <tbody>
            {list && list.length === 0 && <tr><td colSpan="3" className="muted">No domains yet.</td></tr>}
            {(list || []).map((d) => (
              <tr key={d.id}><td>{d.hostname}</td><td>{d.links}</td><td>{fmtDate(d.createdAt)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
