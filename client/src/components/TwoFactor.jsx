import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Flash } from './Common.jsx';

// 2FA step shown after the password: first-time setup (QR) or entering the code
export default function TwoFactorStep({ mode, onDone, onBack }) {
  const [qr, setQr] = useState(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode !== 'setup') return;
    api('/auth/2fa/setup').then(setQr).catch((e) => setMsg({ type: 'err', text: e.message }));
  }, [mode]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/auth/2fa/verify', { method: 'POST', body: { code } });
      await onDone();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Flash msg={msg} />
      {mode === 'setup' && (
        <div className="tfa-setup">
          <p className="muted">Admin accounts need 2-step login. Scan this QR in Google Authenticator, Microsoft Authenticator or Authy.</p>
          {qr && (
            <>
              <img src={qr.qr} alt="2FA QR code" width="180" height="180" className="qr" />
              <div className="hint">Can't scan? Enter this key: <code className="secret">{qr.secret}</code></div>
            </>
          )}
        </div>
      )}
      <form onSubmit={submit}>
        <label>6 digit code</label>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          required
          autoFocus
          className="code-input"
        />
        <button className="auth-btn" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking...' : 'Verify'}</button>
      </form>
      <button type="button" className="link-btn" onClick={onBack}>Back to sign in</button>
    </>
  );
}
