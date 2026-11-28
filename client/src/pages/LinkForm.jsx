import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Flash } from '../components/Common.jsx';
import LinkFields, { EMPTY_LINK } from '../components/LinkFields.jsx';

// Edit Link page (adding a link is a popup on All Links)
export default function LinkForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [domains, setDomains] = useState(null);
  const [f, setF] = useState(EMPTY_LINK);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setDomains(await api('/domains'));
        const l = await api(`/links/${id}`);
        setF({ name: l.name, domainId: l.domainId, slug: l.slug, destination: l.destination, fallback: l.fallback, active: l.active, countryRedirect: l.countryRedirect, countryRules: l.countryRules || [] });
      } catch (err) {
        setMsg({ type: 'err', text: err.message });
      }
    })();
  }, [id]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/links/${id}`, { method: 'PUT', body: f });
      navigate('/links', { state: { msg: { type: 'ok', text: 'Link updated.' } } });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Edit Link</h1>
      <Flash msg={msg} />
      <div className="box">
        <form onSubmit={submit}>
          <LinkFields f={f} setF={setF} domains={domains} />
          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn" type="submit" disabled={busy}>Save</button>
            <Link className="btn light" to="/links">Cancel</Link>
          </div>
        </form>
      </div>
    </>
  );
}
