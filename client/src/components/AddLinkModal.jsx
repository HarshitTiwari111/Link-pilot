import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, isAdmin } from '../api.js';
import { Flash } from './Common.jsx';
import LinkFields, { EMPTY_LINK } from './LinkFields.jsx';

// "+ Add Link" popup on the All Links page
export default function AddLinkModal({ open, user, onClose, onCreated }) {
  const [domains, setDomains] = useState(null);
  const [f, setF] = useState(EMPTY_LINK);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    api('/domains')
      .then((ds) => {
        setDomains(ds);
        setF({ ...EMPTY_LINK, domainId: ds[0]?.id || '' });
      })
      .catch((e) => setMsg({ type: 'err', text: e.message }));
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/links', { method: 'POST', body: f });
      onCreated();
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-back" onMouseDown={() => !busy && onClose()}>
      <div className="modal modal-form" role="dialog" aria-modal="true" aria-labelledby="add-link-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="add-link-title">Add Link</h2>
          <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <Flash msg={msg} />
        {domains && domains.length === 0 && (
          <div className="flash err">
            No domain added yet. {isAdmin(user) ? <Link to="/domains" onClick={onClose}>Add a domain first.</Link> : 'Ask an admin to add a domain.'}
          </div>
        )}
        <form onSubmit={submit}>
          <LinkFields f={f} setF={setF} domains={domains} autoFocus />
          <div className="modal-actions">
            <button type="button" className="btn light" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn" disabled={busy || !domains?.length}>{busy ? 'Saving...' : 'Save link'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
