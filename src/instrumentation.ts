// Timed jobs on Azure (18 Dec 2026). Netlify runs them as scheduled functions (netlify/functions/*.mjs); Azure has no
// such thing, so the server calls the same two protected addresses itself, on the same schedule and with the same key.
// Switched on only where RUN_TIMERS=1 (the Azure website, from go-live): otherwise Azure and Netlify would both read
// the same Outlook inboxes.
// shortcut: one timer per server copy; if the Azure plan is ever scaled out to 2+ copies, keep RUN_TIMERS on one only.
export async function register() {
  // the documented Next.js form: the edge build drops this branch, so Node-only code stays out of it
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.RUN_TIMERS === '1') (await import('./instrumentation-node')).startTimers();
}
