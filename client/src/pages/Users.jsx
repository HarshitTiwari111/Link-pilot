import { useEffect, useState, useCallback } from 'react';
import { api, ROLE_LABEL } from '../api.js';
import { Flash, Modal, fmtDate } from '../components/Common.jsx';

function UserRow({ u, roles, onMsg, reload, onRemove }) {
  const [role, setRole] = useState(u.role);
  const [pw, setPw] = useState('');

  async function run(fn, okText) {
    try {
      await fn();
      onMsg({ type: 'ok', text: okText });
      reload();
    } catch (err) {
      onMsg({ type: 'err', text: err.message });
    }
  }

  return (
    <tr>
      <td>
        {u.name}
        {u.locked && <span className="badge off" style={{ marginLeft: 6 }}>Locked</span>}
        <div className="hint">Last login: {u.lastLoginAt ? fmtDate(u.lastLoginAt) : 'never'}</div>
      </td>
      <td>{u.username}</td>
      <td>
        {!u.canManage ? ROLE_LABEL[u.role] : (
          <div className="row">
            <select value={role} onChange={(e) => setRole(e.target.value)} style={{ width: 'auto' }}>
              {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
            <button className="btn sm" onClick={() => run(() => api(`/users/${u.id}`, { method: 'PUT', body: { role } }), 'Role updated.')}>Save</button>
          </div>
        )}
      </td>
      <td>{u.twoFactorEnabled ? <span className="badge on">On</span> : <span className="badge off">Off</span>}</td>
      <td>
        {u.canManage && (
          <div className="row">
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" style={{ width: 150 }} autoComplete="new-password" />
            <button className="btn sm gray" onClick={() => run(() => api(`/users/${u.id}`, { method: 'PUT', body: { password: pw } }), 'Password changed. User logged out everywhere.').then(() => setPw(''))}>Set</button>
          </div>
        )}
      </td>
      <td>
        {u.canManage && (
          <div className="row">
            {u.locked && <button className="btn sm gray" onClick={() => run(() => api(`/users/${u.id}/unlock`, { method: 'POST' }), 'User unlocked.')}>Unlock</button>}
            {u.twoFactorEnabled && <button className="btn sm gray" onClick={() => run(() => api(`/users/${u.id}/reset-2fa`, { method: 'POST' }), '2FA reset. User sets it up again at next login.')}>Reset 2FA</button>}
            <button className="btn sm red" onClick={() => onRemove(u)}>Remove</button>
          </div>
        )}
      </td>
    </tr>
  );
}

function AddUserModal({ open, roles, onClose, onAdded }) {
  const EMPTY = { name: '', username: '', password: '', role: 'user' };
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!open) return undefined;
    setF(EMPTY);
    setMsg(null);
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/users', { method: 'POST', body: f });
      onAdded();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-back" onMouseDown={() => !busy && onClose()}>
      <div className="modal modal-form modal-sm" role="dialog" aria-modal="true" aria-labelledby="add-user-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="add-user-title">Add User</h2>
          <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <Flash msg={msg} />
        <form onSubmit={submit}>
          <label>Name</label>
          <input type="text" value={f.name} onChange={set('name')} required autoFocus />
          <label>Username</label>
          <input type="text" value={f.username} onChange={set('username')} required autoComplete="off" />
          <label>Password</label>
          <input type="password" value={f.password} onChange={set('password')} required minLength={8} autoComplete="new-password" />
          <label>Role</label>
          <select value={f.role} onChange={set('role')}>
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <div className="hint">Admin: everything. User: links only.</div>
          <div className="modal-actions">
            <button type="button" className="btn light" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn" disabled={busy}>{busy ? 'Saving...' : 'Add user'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Users() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const load = useCallback(() => api('/users').then(setData).catch((e) => setMsg({ type: 'err', text: e.message })), []);
  useEffect(() => { load(); }, [load]);

  async function remove() {
    try {
      await api(`/users/${removing.id}`, { method: 'DELETE' });
      setMsg({ type: 'ok', text: 'User removed.' });
      load();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    }
    setRemoving(null);
  }

  const roles = data?.assignableRoles || [];
  const term = q.trim().toLowerCase();
  const users = (data?.users || []).filter(
    (u) => (!roleFilter || u.role === roleFilter) && (!term || u.name.toLowerCase().includes(term) || u.username.includes(term))
  );

  return (
    <>
      <h1>Users</h1>
      <Flash msg={msg} />
      <div className="box">
        <div className="toolbar">
          <span className="filter-icon" title="Filter" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5L3 5z" /></svg>
          </span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or username" className="toolbar-search" />
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="toolbar-select" aria-label="Filter by role">
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="user">User</option>
          </select>
          {(q || roleFilter) && <button type="button" className="btn light sm" onClick={() => { setQ(''); setRoleFilter(''); }}>Clear</button>}
          <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={() => setAdding(true)}>+ Add User</button>
        </div>
        <table>
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>2FA</th><th>Password</th><th></th></tr></thead>
          <tbody>
            {data && users.length === 0 && <tr><td colSpan="6" className="muted">No users found.</td></tr>}
            {users.map((u) => (
              <UserRow key={u.id} u={u} roles={roles} onMsg={setMsg} reload={load} onRemove={setRemoving} />
            ))}
          </tbody>
        </table>
      </div>
      <AddUserModal
        open={adding}
        roles={roles}
        onClose={() => setAdding(false)}
        onAdded={() => {
          setAdding(false);
          setMsg({ type: 'ok', text: 'User added.' });
          load();
        }}
      />
      <Modal open={!!removing} title="Remove user?" confirmText="Yes, remove" danger onConfirm={remove} onCancel={() => setRemoving(null)}>
        {removing && <>Remove <b>{removing.username}</b>? They will be logged out and cannot sign in again.</>}
      </Modal>
    </>
  );
}
