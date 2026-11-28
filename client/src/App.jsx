import { useEffect, useState, useCallback } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api, loadMe, setSessionEndHandler, isAdmin } from './api.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Setup from './pages/Setup.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Links from './pages/Links.jsx';
import LinkForm from './pages/LinkForm.jsx';
import LinkDetail from './pages/LinkDetail.jsx';
import Domains from './pages/Domains.jsx';
import Users from './pages/Users.jsx';
import AuditLogs from './pages/AuditLogs.jsx';
import Security from './pages/Security.jsx';
import Settings from './pages/Settings.jsx';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = loading, null = logged out
  const [needsSetup, setNeedsSetup] = useState(false);
  const location = useLocation();

  const load = useCallback(async () => {
    try {
      const s = await api('/auth/status');
      setNeedsSetup(s.needsSetup);
      if (s.needsSetup) return setUser(null);
      setUser(await loadMe());
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    setSessionEndHandler(() => setUser(null));
    load();
  }, [load]);

  // keep the alert count fresh when moving between pages
  useEffect(() => {
    if (user) loadMe().then((u) => u && setUser(u)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  if (user === undefined) return <div className="loading">Loading...</div>;

  if (!user) {
    return (
      <Routes>
        <Route path="/setup" element={needsSetup ? <Setup onDone={load} /> : <Navigate to="/login" />} />
        <Route path="/login" element={needsSetup ? <Navigate to="/setup" /> : <Login onDone={load} />} />
        <Route path="*" element={<Navigate to={needsSetup ? '/setup' : '/login'} />} />
      </Routes>
    );
  }

  const admin = isAdmin(user);
  return (
    <Layout user={user} onLogout={() => setUser(null)}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/links" element={<Links user={user} />} />
        <Route path="/links/new" element={<Navigate to="/links" />} />
        <Route path="/links/:id" element={<LinkDetail />} />
        <Route path="/links/:id/edit" element={<LinkForm />} />
        <Route path="/domains" element={admin ? <Domains /> : <Navigate to="/" />} />
        <Route path="/users" element={admin ? <Users user={user} /> : <Navigate to="/" />} />
        <Route path="/audit" element={admin ? <AuditLogs /> : <Navigate to="/" />} />
        <Route path="/security" element={<Security user={user} onChange={load} />} />
        <Route path="/settings" element={<Settings user={user} onLoggedOut={() => setUser(null)} />} />
        <Route path="/login" element={<Navigate to="/" />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  );
}
