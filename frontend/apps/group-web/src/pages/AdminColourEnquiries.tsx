/**
 * AdminColourEnquiries — /admin/colour-enquiries (not in the menu).
 *
 * Same login and session as the Careers admin (main admin or team member);
 * the server checks the token on EVERY request.
 *
 * Tabs:
 *   Enquiries               swatch, customer, city, quantity, date, status, notes, assign
 *   Most requested colours  alike colours counted together -> which shades to add next
 *   Match settings          Delta E limits + "require stock" (main admin can change)
 */

import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, RotateCw } from 'lucide-react';
import { adminColour, ColourApiError, ENQUIRY_STATUSES, type ColourEnquiry, type MatchSettings, type RequestedColour } from '../api/colour';
import { hrLogin, type AdminSession } from '../api/careers';
import './colourAdmin.css';

const SESSION_KEY = 'bi_careers_admin'; // shared with /admin/careers

const when = (iso: string) =>
  new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata',
  });

function Login({ onLogin }: { onLogin: (s: AdminSession) => void }) {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      onLogin(await hrLogin(u.trim(), p));
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Could not log in.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="ca-login" onSubmit={submit}>
      <h1>Colour Enquiries</h1>
      <p>Log in with your BI admin account (the same one as Careers admin).</p>
      <label>Email<input value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" required /></label>
      <label>Password<input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" required /></label>
      {err && <p className="ca-err" role="alert">{err}</p>}
      <button className="ca-btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
    </form>
  );
}

function EnquiryCard({ e, token, onSaved, onAuthError }: {
  e: ColourEnquiry; token: string; onSaved: (e: ColourEnquiry) => void; onAuthError: () => void;
}) {
  const [notes, setNotes] = useState(e.notes ?? '');
  const [assigned, setAssigned] = useState(e.assigned_to ?? '');
  const [msg, setMsg] = useState('');
  const save = async (change: Parameters<typeof adminColour.update>[2]) => {
    setMsg('Saving…');
    try {
      onSaved(await adminColour.update(token, e.id, change));
      setMsg('Saved');
    } catch (x) {
      if (x instanceof ColourApiError && x.status === 401) onAuthError();
      setMsg(x instanceof Error ? x.message : 'Could not save');
    }
  };
  const dirty = notes !== (e.notes ?? '') || assigned !== (e.assigned_to ?? '');
  return (
    <li className="ca-card">
      <span className="ca-swatch" style={{ backgroundColor: e.hex }} aria-hidden="true" />
      <div className="ca-main">
        <div className="ca-top">
          <strong>{e.reference}</strong>
          <span className="ca-muted">{when(e.created_at)}</span>
          <label className="ca-status">
            <span className="ca-sr">Status</span>
            <select value={e.status} onChange={(ev) => save({ status: ev.target.value as ColourEnquiry['status'] })}>
              {ENQUIRY_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <p className="ca-line"><b>{e.name}</b> · <a href={`tel:${e.phone}`}>{e.phone}</a>{e.email && <> · <a href={`mailto:${e.email}`}>{e.email}</a></>} · {e.city}</p>
        <p className="ca-line">
          Colour <b>{e.hex}</b>{e.search_text && e.search_text !== e.hex && <> (searched “{e.search_text}”)</>}
          {e.closest_shade_code && <> · closest {e.closest_shade_code} {e.closest_shade_name} (ΔE {e.delta_e})</>}
        </p>
        <p className="ca-line ca-muted">
          {[e.quantity && `Quantity: ${e.quantity}`, e.room && `Room: ${e.room}`, e.surface && `Surface: ${e.surface}`,
            e.finish && `Finish: ${e.finish}`, e.pack_litres && `Pack: ${e.pack_litres} L`, e.match_type && `Showed: ${e.match_type}`]
            .filter(Boolean).join(' · ')}
        </p>
        {e.message && <p className="ca-msg">“{e.message}”</p>}
        <div className="ca-edit">
          <label>Assigned to<input value={assigned} onChange={(ev) => setAssigned(ev.target.value)} placeholder="team member email" /></label>
          <label>Notes<textarea value={notes} onChange={(ev) => setNotes(ev.target.value)} rows={2} /></label>
          <button className="ca-btn ca-btn-sm" disabled={!dirty} onClick={() => save({ notes, assigned_to: assigned })}>Save</button>
          <span className="ca-muted" role="status">{msg}</span>
        </div>
      </div>
    </li>
  );
}

export default function AdminColourEnquiries() {
  const [session, setSession] = useState<AdminSession | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null'); } catch { return null; }
  });
  const [tab, setTab] = useState<'list' | 'report' | 'settings'>('list');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<ColourEnquiry[] | null>(null);
  const [report, setReport] = useState<RequestedColour[] | null>(null);
  const [settings, setSettings] = useState<MatchSettings | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [settingsMsg, setSettingsMsg] = useState('');

  useEffect(() => { document.title = 'Colour Enquiries – BI Admin'; }, []);

  const logout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
  };
  const login = (s: AdminSession) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSession(s);
  };

  useEffect(() => {
    if (!session) return;
    setError('');
    const fail = (x: unknown) => {
      if (x instanceof ColourApiError && x.status === 401) logout();
      setError(x instanceof Error ? x.message : 'Could not load.');
    };
    if (tab === 'list') { setItems(null); adminColour.list(session.token, status || undefined, q.trim() || undefined).then(setItems).catch(fail); }
    if (tab === 'report') { setReport(null); adminColour.report(session.token).then(setReport).catch(fail); }
    if (tab === 'settings') { setSettings(null); adminColour.getSettings(session.token).then(setSettings).catch(fail); }
  }, [session, tab, status, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) return <main className="ca-root"><Login onLogin={login} /></main>;

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings || !session) return;
    setSettingsMsg('Saving…');
    try {
      setSettings(await adminColour.putSettings(session.token, settings));
      setSettingsMsg('Saved. New searches use these limits.');
    } catch (x) {
      setSettingsMsg(x instanceof Error ? (x instanceof ColourApiError && x.status === 403 ? 'Only the main admin can change these.' : x.message) : 'Could not save');
    }
  }

  return (
    <main className="ca-root">
      <header className="ca-head">
        <div>
          <h1>Colour Enquiries</h1>
          <p className="ca-muted">Logged in as {session.name} ({session.role === 'owner' ? 'main admin' : 'team'})</p>
        </div>
        <button className="ca-btn ca-btn-ghost" onClick={logout}><LogOut size={16} aria-hidden="true" /> Log out</button>
      </header>

      <nav className="ca-tabs" role="tablist" aria-label="Sections">
        {([['list', 'Enquiries'], ['report', 'Most requested colours'], ['settings', 'Match settings']] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>

      {error && <p className="ca-err" role="alert">{error} <button className="ca-link" onClick={() => setReload((n) => n + 1)}><RotateCw size={14} /> Try again</button></p>}

      {tab === 'list' && (
        <>
          <form className="ca-filters" onSubmit={(e) => { e.preventDefault(); setReload((n) => n + 1); }}>
            <label>Status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All</option>
                {ENQUIRY_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>Search<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="name, city, phone, BIC-…, #hex" /></label>
            <button className="ca-btn ca-btn-sm">Search</button>
          </form>
          {items === null && !error && <p className="ca-muted">Loading…</p>}
          {items?.length === 0 && <p className="ca-empty">No colour enquiries {status ? `with status “${status}”` : 'yet'}.</p>}
          {items && items.length > 0 && (
            <ul className="ca-list">
              {items.map((e) => (
                <EnquiryCard key={e.id} e={e} token={session.token} onAuthError={logout}
                  onSaved={(n) => setItems((all) => all?.map((x) => (x.id === n.id ? n : x)) ?? null)} />
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'report' && (
        <>
          <p className="ca-muted">Requests for colours that look alike (ΔE ≤ 3) are counted together. Most asked first: good candidates for new shades.</p>
          {report === null && !error && <p className="ca-muted">Loading…</p>}
          {report?.length === 0 && <p className="ca-empty">No colour enquiries yet.</p>}
          {report && report.length > 0 && (
            <table className="ca-table">
              <thead><tr><th>Colour</th><th>Requests</th><th>Closest BI shade</th><th>Searched as</th><th>Last asked</th></tr></thead>
              <tbody>
                {report.map((r) => (
                  <tr key={r.hex + r.last}>
                    <td><span className="ca-swatch ca-swatch-sm" style={{ backgroundColor: r.hex }} /> {r.hex}</td>
                    <td><b>{r.count}</b></td>
                    <td>{r.closest_shade_code ? `${r.closest_shade_code} ${r.closest_shade_name ?? ''} (ΔE ${r.delta_e})` : '-'}</td>
                    <td>{r.searches.join(', ') || '-'}</td>
                    <td>{when(r.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {tab === 'settings' && settings && (
        <form className="ca-settings" onSubmit={saveSettings}>
          <label>Exact match: ΔE up to
            <input type="number" step="0.1" min="0.1" max="5" value={settings.exact_max} disabled={session.role !== 'owner'}
              onChange={(e) => setSettings({ ...settings, exact_max: Number(e.target.value) })} />
          </label>
          <label>Close match: ΔE up to
            <input type="number" step="0.1" min="0.2" max="20" value={settings.close_max} disabled={session.role !== 'owner'}
              onChange={(e) => setSettings({ ...settings, close_max: Number(e.target.value) })} />
          </label>
          <label className="ca-check">
            <input type="checkbox" checked={settings.require_stock} disabled={session.role !== 'owner'}
              onChange={(e) => setSettings({ ...settings, require_stock: e.target.checked })} />
            Only suggest products that are in stock (turn on when stock in the system is up to date)
          </label>
          {session.role === 'owner' ? <button className="ca-btn">Save settings</button> : <p className="ca-muted">Only the main admin can change these.</p>}
          <p className="ca-muted" role="status">{settingsMsg}</p>
        </form>
      )}
    </main>
  );
}
