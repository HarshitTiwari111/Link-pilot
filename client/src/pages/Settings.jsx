import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, isAdmin } from '../api.js';
import { Flash } from '../components/Common.jsx';

export default function Settings({ user, onLoggedOut }) {
  const [pw, setPw] = useState({ current: '', next: '' });
  const [fallback, setFallback] = useState('');
  const [msg, setMsg] = useState(null);
  const navigate = useNavigate();
  const admin = isAdmin(user);

  useEffect(() => {
    api('/settings').then((s) => setFallback(s.defaultFallback || '')).catch(() => {});
  }, []);

  async function changePw(e) {
    e.preventDefault();
    try {
      await api('/settings/password', { method: 'POST', body: pw });
      // all sessions end after a password change: sign in again with the new password
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      onLoggedOut();
      navigate('/login');
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }

  async function saveFallback(e) {
    e.preventDefault();
    try {
      await api('/settings/fallback', { method: 'POST', body: { defaultFallback: fallback } });
      setMsg({ type: 'ok', text: 'Default fallback saved.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }

  return (
    <>
      <h1>Settings</h1>
      <Flash msg={msg} />
      <div className="box">
        <h2>Change password</h2>
        <form onSubmit={changePw}>
          <label>Current password</label>
          <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required autoComplete="current-password" />
          <label>New password</label>
          <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={8} autoComplete="new-password" />
          <div className="hint">You will be logged out from all devices and sign in again with the new password.</div>
          <div style={{ marginTop: 16 }}><button className="btn" type="submit">Change password</button></div>
        </form>
      </div>
      {admin && (
        <div className="box">
          <h2>Default fallback URL</h2>
          <form onSubmit={saveFallback}>
            <input type="url" value={fallback} onChange={(e) => setFallback(e.target.value)} placeholder="https://..." />
            <div className="hint">Used when a link is off and has no own fallback, or the slug does not exist. Empty = show "Link not found".</div>
            <div style={{ marginTop: 16 }}><button className="btn" type="submit">Save</button></div>
          </form>
        </div>
      )}
    </>
  );
}
