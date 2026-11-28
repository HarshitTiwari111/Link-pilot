import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Flash, StatusBadge, CopyButton, BarChart, fmtDate } from '../components/Common.jsx';
import { countryName } from '../countries.js';

export default function LinkDetail() {
  const { id } = useParams();
  const [l, setL] = useState(null);
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    Promise.all([api(`/links/${id}`), api(`/links/${id}/stats`)])
      .then(([link, stats]) => { setL(link); setS(stats); })
      .catch((err) => setMsg({ type: 'err', text: err.message }));
  }, [id]);

  if (msg) return <Flash msg={msg} />;
  if (!l || !s) return <div className="muted">Loading...</div>;

  return (
    <>
      <h1>{l.name}</h1>
      <div className="box">
        <p><b>Cloak link:</b> <code>{l.cloakUrl}</code> <CopyButton text={l.cloakUrl} /></p>
        <p><b>Destination:</b> {l.destination}</p>
        <p><b>Fallback:</b> {l.fallback || <span className="muted">none</span>}</p>
        <p><b>Country wise redirect:</b> {l.countryRedirect ? <span className="badge on">On</span> : <span className="muted">Off</span>}</p>
        {l.countryRedirect && (
          <table style={{ marginBottom: 14 }}>
            <thead><tr><th>Country</th><th>Goes to</th></tr></thead>
            <tbody>
              {l.countryRules.map((r) => <tr key={r.country}><td>{countryName(r.country)} ({r.country})</td><td className="url" title={r.url}>{r.url}</td></tr>)}
              <tr><td className="muted">All other countries</td><td className="url" title={l.destination}>{l.destination}</td></tr>
            </tbody>
          </table>
        )}
        <p><b>Status:</b> <StatusBadge active={l.active} /> &nbsp; <b>Total clicks:</b> {l.clicks}</p>
        <Link className="btn" to={`/links/${l.id}/edit`}>Edit</Link>
      </div>

      <div className="box">
        <h2>Clicks, last 30 days</h2>
        <BarChart data={s.days.slice(-14).map((d) => ({ label: d.day.slice(8), value: d.clicks }))} />
        <table style={{ marginTop: 10 }}>
          <thead><tr><th>Day</th><th>Clicks</th></tr></thead>
          <tbody>
            {s.days.slice().reverse().map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.clicks}</td></tr>)}
          </tbody>
        </table>
      </div>

      <div className="box">
        <h2>Clicks by country</h2>
        <table>
          <thead><tr><th>Country</th><th>Clicks</th></tr></thead>
          <tbody>
            {s.countries.length === 0 && <tr><td colSpan="2" className="muted">No clicks yet.</td></tr>}
            {s.countries.map((c) => <tr key={c.country}><td>{c.country}</td><td>{c.clicks}</td></tr>)}
          </tbody>
        </table>
      </div>

      <div className="box">
        <h2>History</h2>
        <table>
          <thead><tr><th>When</th><th>Old destination</th><th>New destination</th><th>By</th></tr></thead>
          <tbody>
            {s.history.length === 0 && <tr><td colSpan="4" className="muted">Destination not changed yet.</td></tr>}
            {s.history.map((h, i) => (
              <tr key={i}>
                <td>{fmtDate(h.at)}</td>
                <td className="url" title={h.oldDestination}>{h.oldDestination}</td>
                <td className="url" title={h.newDestination}>{h.newDestination}</td>
                <td>{h.by}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
