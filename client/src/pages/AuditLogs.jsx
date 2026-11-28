import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Flash, fmtDate } from '../components/Common.jsx';

function details(d) {
  if (!d || typeof d !== 'object') return '';
  return Object.entries(d)
    .filter(([, v]) => v !== '' && v !== undefined && v !== null)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(' | ');
}

export default function AuditLogs() {
  const [data, setData] = useState(null);
  const [action, setAction] = useState('');
  const [user, setUser] = useState('');
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    const q = new URLSearchParams({ page: String(page) });
    if (action) q.set('action', action);
    if (user.trim()) q.set('user', user.trim());
    api(`/audit?${q}`).then(setData).catch((e) => setMsg({ type: 'err', text: e.message }));
  }, [page, action, user]);

  return (
    <>
      <h1>Audit Logs</h1>
      <Flash msg={msg} />
      <div className="box">
        <div className="row" style={{ marginBottom: 14 }}>
          <select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} style={{ width: 'auto' }}>
            <option value="">All actions</option>
            {(data?.actions || []).map((a) => <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>)}
          </select>
          <input type="search" value={user} onChange={(e) => { setUser(e.target.value); setPage(1); }} placeholder="Username" style={{ width: 200 }} />
          <span className="muted" style={{ marginLeft: 'auto' }}>{data ? `${data.total} entries` : ''}</span>
        </div>
        <table>
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Target</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {data && data.rows.length === 0 && <tr><td colSpan="6" className="muted">Nothing found.</td></tr>}
            {(data?.rows || []).map((a) => (
              <tr key={a.id}>
                <td>{fmtDate(a.at)}</td>
                <td>{a.username || <span className="muted">-</span>}</td>
                <td><span className={`badge ${a.action.includes('failed') || a.action.includes('locked') ? 'off' : 'info'}`}>{a.action.replace(/_/g, ' ')}</span></td>
                <td>{a.target}</td>
                <td className="url" title={details(a.details)}>{details(a.details)}</td>
                <td>{a.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.pages > 1 && (
          <div className="row" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
            <button className="btn sm light" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="muted">Page {data.page} of {data.pages}</span>
            <button className="btn sm light" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </div>
    </>
  );
}
