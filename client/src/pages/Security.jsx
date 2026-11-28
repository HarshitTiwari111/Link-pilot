import { useEffect, useState, useCallback } from 'react';
import { api, isAdmin } from '../api.js';
import { Flash, Modal, fmtDate } from '../components/Common.jsx';

const ALERT_LABEL = {
  new_device: 'New device',
  locked: 'Account locked',
  failed_logins: 'Wrong passwords',
  token_reuse: 'Suspicious session',
  backup_failed: 'Backup failed',
};

function shortAgent(ua = '') {
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${b} on ${os}` : b;
}

export default function Security({ user, onChange }) {
  const [sessions, setSessions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [backups, setBackups] = useState(null);
  const [msg, setMsg] = useState(null);
  const [askOthers, setAskOthers] = useState(false);
  const [tfa, setTfa] = useState(null);
  const [code, setCode] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([api('/auth/sessions'), api('/auth/alerts')]);
      setSessions(s);
      setAlerts(a);
      if (a.some((x) => !x.read)) {
        await api('/auth/alerts/read', { method: 'POST' });
        onChange();
      }
      if (user.role === 'admin') setBackups(await api('/backups'));
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    }
  }, [user.role, onChange]);

  useEffect(() => { load(); }, [load]);

  async function revoke(id) {
    await api(`/auth/sessions/${id}`, { method: 'DELETE' }).catch(() => {});
    setMsg({ type: 'ok', text: 'Device logged out.' });
    load();
  }

  async function revokeOthers() {
    try {
      await api('/auth/sessions/revoke-others', { method: 'POST' });
      setMsg({ type: 'ok', text: 'All other devices are logged out.' });
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    }
    setAskOthers(false);
    load();
  }

  async function backupNow() {
    try {
      const r = await api('/backups', { method: 'POST' });
      setMsg({ type: 'ok', text: `Backup saved: ${r.name}` });
      setBackups(await api('/backups'));
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    }
  }

  async function enable2fa(e) {
    e.preventDefault();
    try {
      await api('/auth/2fa/my-enable', { method: 'POST', body: { code } });
      setMsg({ type: 'ok', text: '2FA is on. You will need a code at every login.' });
      setTfa(null);
      setCode('');
      onChange();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }

  return (
    <>
      <h1>Security</h1>
      <Flash msg={msg} />

      <div className="box">
        <h2>2-step login (2FA)</h2>
        {user.twoFactorEnabled ? (
          <p><span className="badge on">On</span> &nbsp;Your account asks for a code from your authenticator app at every login.</p>
        ) : isAdmin(user) ? (
          <p className="muted">Required for your role. It will be set up at your next login.</p>
        ) : tfa ? (
          <form onSubmit={enable2fa}>
            <p className="muted">Scan this QR in Google Authenticator, Microsoft Authenticator or Authy, then enter the code.</p>
            <img src={tfa.qr} alt="2FA QR code" width="170" height="170" className="qr" />
            <div className="hint">Key: <code className="secret">{tfa.secret}</code></div>
            <label>6 digit code</label>
            <div className="row">
              <input type="text" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ width: 160 }} required />
              <button className="btn" type="submit" disabled={code.length !== 6}>Turn on</button>
            </div>
          </form>
        ) : (
          <div className="row">
            <span className="badge off">Off</span>
            <button className="btn sm" onClick={() => api('/auth/2fa/my-setup').then(setTfa).catch((e) => setMsg({ type: 'err', text: e.message }))}>Turn on 2FA</button>
          </div>
        )}
      </div>

      <div className="box">
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Logged in devices</h2>
          <button className="btn sm red" style={{ marginLeft: 'auto' }} onClick={() => setAskOthers(true)} disabled={sessions.length < 2}>Logout all other devices</button>
        </div>
        <table>
          <thead><tr><th>Device</th><th>IP</th><th>Signed in</th><th></th></tr></thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <td>{shortAgent(s.userAgent)} {s.current && <span className="badge on">This device</span>}</td>
                <td>{s.ip}</td>
                <td>{fmtDate(s.createdAt)}</td>
                <td>{!s.current && <button className="btn sm gray" onClick={() => revoke(s.id)}>Logout</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="box">
        <h2>Login alerts</h2>
        <table>
          <thead><tr><th>When</th><th>Alert</th><th>Details</th><th>IP / Device</th></tr></thead>
          <tbody>
            {alerts.length === 0 && <tr><td colSpan="4" className="muted">No alerts.</td></tr>}
            {alerts.map((a) => (
              <tr key={a.id}>
                <td>{fmtDate(a.at)}</td>
                <td><span className="badge off">{ALERT_LABEL[a.type] || a.type}</span></td>
                <td>{a.message}</td>
                <td>{a.ip}{a.userAgent ? <div className="hint">{shortAgent(a.userAgent)}</div> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {user.role === 'admin' && (
        <div className="box">
          <div className="row" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Backups</h2>
            <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={backupNow}>Backup now</button>
          </div>
          <p className="hint">Automatic backup runs every day and is saved in the server/backups folder.</p>
          <table>
            <thead><tr><th>Backup</th><th>Saved</th></tr></thead>
            <tbody>
              {backups && backups.length === 0 && <tr><td colSpan="2" className="muted">No backups yet.</td></tr>}
              {(backups || []).map((b) => <tr key={b.name}><td><code>{b.name}</code></td><td>{fmtDate(b.at)}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={askOthers} title="Logout other devices?" confirmText="Yes, logout others" danger onConfirm={revokeOthers} onCancel={() => setAskOthers(false)}>
        Every other browser and device signed in to your account will be logged out. This device stays logged in.
      </Modal>
    </>
  );
}
