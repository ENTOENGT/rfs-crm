// The timed jobs themselves (loaded by src/instrumentation.ts on the Node.js server only).
import { createHmac } from 'crypto';

export function startTimers() {
  const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
  const call = async (job: string, query = '') => {
    const key = createHmac('sha256', process.env.SESSION_SECRET || '').update(job).digest('hex');
    const res = await fetch(`${base}/api/cron/${job}${query}`, { method: 'POST', headers: { 'x-cron-key': key }, cache: 'no-store' });
    const text = await res.text();
    console.log(`[timer] ${job}${query} ${res.status} ${text.slice(0, 300)}`);
    return { ok: res.ok, text };
  };
  const every = (ms: number, job: () => Promise<unknown>) => {
    let busy = false;
    setInterval(async () => {
      if (busy) return;                       // the last run is still going: skip this tick
      busy = true;
      try { await job(); } catch (e) { console.log('[timer] failed', e); } finally { busy = false; }
    }, ms);
  };
  every(2 * 60_000, async () => {             // same as netlify/functions/inbox-check.mjs
    for (let i = 0; i < 3; i++) {
      const r = await call('inbox-check');
      let more = false;
      try { more = !!JSON.parse(r.text).more; } catch { /* not JSON: stop */ }
      if (!r.ok || !more) break;
    }
    await call('inbox-check', '?phase=read');
  });
  every(60 * 60_000, () => call('shipment-reminders'));   // same as netlify/functions/shipment-reminders.mjs
  console.log('[timer] timed jobs on: Outlook check every 2 minutes, shipment reminders every hour');
}
