import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Flash } from '../components/Common.jsx';
import AuthShell, { PasswordInput } from '../components/AuthShell.jsx';
import TwoFactorStep from '../components/TwoFactor.jsx';

// First Admin account. Works only when there are no users yet.
export default function Setup({ onDone }) {
  const [f, setF] = useState({ name: '', username: '', password: '' });
  const [msg, setMsg] = useState(null);
  const [tfa, setTfa] = useState(false);
  const navigate = useNavigate();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function done() {
    await onDone();
    navigate('/');
  }

  async function submit(e) {
    e.preventDefault();
    try {
      const r = await api('/auth/setup', { method: 'POST', body: f });
      if (r.step === '2fa-setup') setTfa(true);
      else await done();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
  }

  if (tfa) {
    return (
      <AuthShell title="Set up 2-step login" subtitle="One time setup for your account">
        <TwoFactorStep mode="setup" onDone={done} onBack={() => navigate('/login')} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create Admin" subtitle="First account. This page works only once.">
      <Flash msg={msg} />
      <form onSubmit={submit}>
        <label>Name</label>
        <input type="text" value={f.name} onChange={set('name')} required />
        <label>Username</label>
        <input type="text" value={f.username} onChange={set('username')} required autoComplete="username" />
        <label>Password</label>
        <PasswordInput value={f.password} onChange={set('password')} required minLength={8} autoComplete="new-password" />
        <button className="auth-btn" type="submit">Create account</button>
      </form>
    </AuthShell>
  );
}
