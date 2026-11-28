import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Flash } from '../components/Common.jsx';
import AuthShell, { PasswordInput } from '../components/AuthShell.jsx';
import TwoFactorStep from '../components/TwoFactor.jsx';

export default function Login({ onDone }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState(null); // null | 'setup' | 'verify'
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function done() {
    await onDone();
    navigate('/');
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api('/auth/login', { method: 'POST', body: { username, password } });
      setPassword('');
      if (r.step === '2fa-setup') setStep('setup');
      else if (r.step === '2fa-verify') setStep('verify');
      else await done();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (step) {
    return (
      <AuthShell
        title={step === 'setup' ? 'Set up 2-step login' : 'Enter your code'}
        subtitle={step === 'setup' ? 'One time setup for your account' : 'Open your authenticator app and enter the 6 digit code'}
      >
        <TwoFactorStep mode={step} onDone={done} onBack={() => setStep(null)} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Sign in" subtitle="Enter your credentials to access your dashboard">
      <Flash msg={msg} />
      <form onSubmit={submit}>
        <label>Username</label>
        <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus autoComplete="username" />
        <label>Password</label>
        <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        <button className="auth-btn" type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </AuthShell>
  );
}
