'use client';
import { useEffect, useState } from 'react';
import { api } from './api';
import { ModalX } from '@/components/ModalX';

let outlookState: Promise<any> | null = null;
const outlook = () => (outlookState ??= api('/api/outlook').catch(() => { outlookState = null; return {}; }));

type Item = { r: any; d: any; to: string[]; cc: string[]; subject: string; body: string; on: boolean; open: boolean;
  state: 'ready' | 'sending' | 'sent' | 'failed'; note?: string; warnings?: string[]; anyway?: boolean };

/**
 * "Email all from my Outlook": the rate request goes to every agent in this group that has not answered yet — one email each
 * (agents never see each other), from your own Outlook, each noted on its request. Only for connected Outlook pilot users.
 * 14 Dec: nothing goes straight away — each agent's own draft (their name, their address) is shown first to check or change.
 */
export function SendAllRates({ requests, onDone }: { requests: any[]; onDone: () => void }) {
  const [ok, setOk] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { outlook().then((s) => setOk(!!(s?.configured && s?.pilot && s?.connected && !s?.last_error))); }, []);
  const waiting = requests.filter((r) => r.status === 'requested');
  if (!ok || waiting.length < 2) return null;

  const set = (i: number, p: Partial<Item>) => setItems((xs) => xs!.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const load = async () => {
    setLoading(true); setErr('');
    try {
      setItems(await Promise.all(waiting.map(async (r, k): Promise<Item> => {
        const d = await api(`/api/email-draft?${new URLSearchParams({ kind: 'vendor_request', id: r.id })}`);
        const to = d.recipients.filter((x: any) => x.picked && x.place !== 'cc').map((x: any) => x.email);
        const cc = d.recipients.filter((x: any) => x.picked && x.place === 'cc').map((x: any) => x.email);
        return { r, d, to, cc, subject: d.subject, body: d.body, on: to.length > 0, open: k === 0, state: 'ready',
          note: to.length ? undefined : 'No email saved for this agent — add one under Agents' };
      })));
    } catch (e: any) { setErr(e.message); }
    setLoading(false);
  };
  const sendAll = async () => {
    setBusy(true);
    for (let i = 0; i < items!.length; i++) {
      const x = items![i];
      if (!x.on || x.state === 'sent' || !x.to.length) continue;
      set(i, { state: 'sending', note: undefined });
      try {
        await api('/api/email-send', { body: { kind: 'vendor_request', id: x.r.id, update: x.d.update, to: x.to, cc: x.cc, subject: x.subject, body: x.body, checked: !!x.anyway } });
        set(i, { state: 'sent', warnings: undefined });
      } catch (e: any) {
        if (e.code === 'CHECK_EMAIL') set(i, { state: 'failed', open: true, warnings: e.details?.warnings ?? [], note: 'Not sent — please check:' });
        else set(i, { state: 'failed', note: `Not sent: ${e.message}` });
      }
    }
    setBusy(false);
    onDone();
  };
  const pending = items?.filter((x) => x.on && x.state !== 'sent' && x.to.length) ?? [];
  const sentN = items?.filter((x) => x.state === 'sent').length ?? 0;

  return <>
    <button className="linkish" disabled={loading} onClick={load}>{loading ? 'Preparing the emails…' : `Email all ${waiting.length} from my Outlook`}</button>
    {err && <span className="small flag" style={{ marginLeft: 6 }}>{err}</span>}
    {items && <div className="modal-bg"><div className="modal wide" role="dialog" aria-label="Check the rate requests">
      <ModalX onClose={() => setItems(null)} />
      <h2 style={{ marginTop: 0 }}>Check the {items.length} rate requests before they go</h2>
      <p className="small muted" style={{ marginTop: 0 }}>Each agent gets their own email from your Outlook — they never see each other. Open an agent to read or change their email.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}>
        {items.map((x, i) => <div key={x.r.id} className="panel" style={{ margin: 0, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label className="check" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={x.on} disabled={!x.to.length || x.state === 'sent' || busy} onChange={(e) => set(i, { on: e.target.checked })} />
              <b>{x.r.vendor_name}</b></label>
            <span className="small muted">{x.r.request_no} · to {x.to.join(', ') || '—'}{x.cc.length ? ` · cc ${x.cc.join(', ')}` : ''}</span>
            <span style={{ marginLeft: 'auto' }} className="small">
              {x.state === 'sent' ? <b>Sent ✓</b> : x.state === 'sending' ? 'Sending…'
                : <button className="linkish" onClick={() => set(i, { open: !x.open })}>{x.open ? 'Hide email' : 'Check email'}</button>}</span>
          </div>
          {x.note && <div className={`small ${x.state === 'failed' || !x.to.length ? 'flag' : 'muted'}`} style={{ marginTop: 6 }}>{x.note}</div>}
          {x.warnings?.length ? <div className="msg warn small" style={{ marginTop: 6 }}>
            <ul style={{ margin: '0 0 6px', paddingLeft: 18 }}>{x.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            <label className="check" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={!!x.anyway} onChange={(e) => set(i, { anyway: e.target.checked })} /> It is fine — send this one anyway</label></div> : null}
          {x.open && x.state !== 'sent' && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            <label className="f"><span>Subject</span><input value={x.subject} onChange={(e) => set(i, { subject: e.target.value })} /></label>
            <label className="f"><span>Email</span><textarea rows={12} value={x.body} onChange={(e) => set(i, { body: e.target.value })} /></label>
          </div>}
        </div>)}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
        <button className="btn primary" disabled={busy || !pending.length} onClick={sendAll}>
          {busy ? 'Sending…' : `Send ${pending.length} email${pending.length === 1 ? '' : 's'}`}</button>
        <button className="btn" disabled={busy} onClick={() => setItems(null)}>{sentN ? 'Close' : 'Cancel'}</button>
        {sentN > 0 && <span className="small muted">{sentN} sent.</span>}
      </div>
    </div></div>}
  </>;
}
