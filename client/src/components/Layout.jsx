import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { api, isAdmin, ROLE_LABEL } from '../api.js';
import { Modal } from './Common.jsx';
import { useTheme } from '../theme.js';

const Icon = {
  user: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  ),
  shield: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  moon: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  ),
  sun: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  ),
  logout: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" />
    </svg>
  ),
};

const sv = (d) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="side-icon">{d}</svg>
);
const SideIcon = {
  dashboard: sv(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>),
  links: sv(<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>),
  globe: sv(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>),
  users: sv(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></>),
  list: sv(<><path d="M9 6h12M9 12h12M9 18h12" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>),
};

function UserMenu({ user, onAskLogout }) {
  const [open, setOpen] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const ref = useRef(null);
  const navigate = useNavigate();
  const initial = (user.name || user.username || '?').trim().charAt(0).toUpperCase();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <div className="umenu" ref={ref}>
      <button type="button" className="umenu-btn" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>
        <span className="avatar">{initial}{user.unreadAlerts > 0 && <span className="avatar-dot" />}</span>
        <svg className={`caret ${open ? 'up' : ''}`} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="umenu-pop" role="menu">
          <div className="umenu-head">
            <span className="avatar lg">{initial}</span>
            <div>
              <div className="umenu-name">{user.name}</div>
              <div className="umenu-role">{ROLE_LABEL[user.role]}</div>
            </div>
          </div>
          <button type="button" role="menuitem" className="umenu-item" onClick={() => go('/settings')}>{Icon.user}My account</button>
          <button type="button" role="menuitem" className="umenu-item" onClick={() => go('/security')}>
            {Icon.shield}Security
            {user.unreadAlerts > 0 && <span className="umenu-count">{user.unreadAlerts > 9 ? '9+' : user.unreadAlerts}</span>}
          </button>
          <button type="button" role="menuitem" className="umenu-item" onClick={toggleTheme}>
            {theme === 'dark' ? Icon.sun : Icon.moon}{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
          <button type="button" role="menuitem" className="umenu-item danger" onClick={() => { setOpen(false); onAskLogout(); }}>{Icon.logout}Logout</button>
        </div>
      )}
    </div>
  );
}

export default function Layout({ user, onLogout, children }) {
  const navigate = useNavigate();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const mq = '(max-width: 760px)';
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(mq).matches);
  const [drawer, setDrawer] = useState(false); // phone menu open?
  useEffect(() => {
    const m = window.matchMedia(mq);
    const on = () => {
      setIsMobile(m.matches);
      setDrawer(false);
    };
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    // no page scroll behind the open phone menu
    document.body.style.overflow = drawer ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawer]);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('lp-sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });
  const admin = isAdmin(user);

  function toggleSidebar() {
    if (isMobile) return setDrawer((d) => !d); // phone: slide-in menu
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('lp-sidebar', next ? 'collapsed' : 'open');
    } catch {
      /* storage blocked */
    }
  }

  async function logout() {
    setBusy(true);
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setBusy(false);
    setAsk(false);
    onLogout();
    navigate('/login');
  }

  const cls = ({ isActive }) => (isActive ? 'on' : '');

  const item = (to, label, icon, end) => (
    <NavLink to={to} end={end} className={cls} title={collapsed && !isMobile ? label : undefined} onClick={() => setDrawer(false)}>
      {icon}<span className="side-label">{label}</span>
    </NavLink>
  );

  return (
    <div className={`shell${collapsed && !isMobile ? ' collapsed' : ''}${isMobile ? ' mobile' : ''}${drawer ? ' drawer-open' : ''}`}>
      <div className="nav">
        <div className="brand-wrap">
          <NavLink to="/" className="brand">
            <span className="brand-logo">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
            </span>
            <span className="brand-name">LinkPilot</span>
          </NavLink>
          <button type="button" className="burger" onClick={toggleSidebar} aria-label={isMobile ? (drawer ? 'Close menu' : 'Open menu') : collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={isMobile ? drawer : !collapsed} title={isMobile ? 'Menu' : collapsed ? 'Expand' : 'Collapse'}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </div>
        <div className="right">
          <UserMenu user={user} onAskLogout={() => setAsk(true)} />
        </div>
      </div>
      <div className="side">
        {item('/', 'Dashboard', SideIcon.dashboard, true)}
        {item('/links', 'All Links', SideIcon.links, true)}
        {admin && item('/domains', 'Domains', SideIcon.globe)}
        {admin && item('/users', 'Users', SideIcon.users)}
        {admin && item('/audit', 'Audit Logs', SideIcon.list)}
      </div>
      {drawer && <div className="drawer-back" onClick={() => setDrawer(false)} />}
      <div className="main">{children}</div>
      <Modal open={ask} title="Logout?" confirmText="Yes, logout" danger busy={busy} onConfirm={logout} onCancel={() => setAsk(false)}>
        Are you sure you want to logout?
      </Modal>
    </div>
  );
}
