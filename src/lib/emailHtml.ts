// The email's HTML, made from the text the person can edit (7 Dec 2026). Pure, so the draft box can show the same
// preview the customer will get (18 Dec 2026); the server sends exactly this.
export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 23 Nov: the email text as simple HTML (paragraphs, line breaks); a block still there unchanged becomes its table. */
export function toHtml(body: string, blocks: { text: string; html: string }[] = []) {
  // 7 Dec: spaces at line ends, Windows line breaks and extra blank lines (Outlook / the browser add them) do not stop the table
  const norm = (t: string) => t.replace(/\r/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  let rest = norm(body), out = '';
  const b = blocks.map((x) => ({ ...x, text: norm(x.text) })).find((x) => x.text && rest.includes(x.text));
  // 11 Dec: a block of two or more "Label: value" lines (shipment details, shipper / consignee…) goes as a neat two-column table
  const KV = /^(?:[-•]\s*)?([A-Za-z][^:\n]{0,40}):\s+(\S.*)$/;
  // 15 Dec: a line with no label carries on the value above it (a long Remarks), so the whole block stays one table
  const kv = (p: string) => {
    const ls: string[] = [];
    for (const l of p.split('\n').map((x) => x.trim()).filter(Boolean)) {
      if (/https?:\/\//.test(l)) return null;
      if (KV.test(l)) ls.push(l); else if (ls.length) ls[ls.length - 1] += ` ${l}`; else return null;
    }
    return ls.length >= 2 || (ls.length === 1 && p.includes('\n')) ? ls : null;
  };
  const kvTable = (ls: string[]) => `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 12px;font-family:Arial,sans-serif;font-size:13px;width:100%;max-width:640px">`
    + ls.map((l, i) => { const [, k, v] = l.match(KV)!; return `<tr style="background:${i % 2 ? '#f6f8fb' : '#ffffff'}"><td style="padding:5px 12px 5px 8px;color:#4b5563;white-space:nowrap;vertical-align:top;border-bottom:1px solid #edf2f7">${esc(k)}</td><td style="padding:5px 8px;color:#111827;font-weight:600;vertical-align:top;border-bottom:1px solid #edf2f7">${esc(v)}</td></tr>`; }).join('') + `</table>`;
  // 15 Dec: detail blocks next to each other (request, then shipment) go as ONE table
  const para = (t: string) => {
    const out: string[] = []; let rows: string[] = [];
    const flush = () => { if (rows.length) out.push(kvTable(rows)); rows = []; };
    for (const p of t.split(/\n{2,}/)) {
      const t2 = p.trim(); if (!t2) continue;
      const k = kv(t2);
      if (k) { rows.push(...k); continue; }
      flush(); out.push(`<p style="margin:0 0 12px">${esc(t2).replace(/\n/g, '<br>')}</p>`);
    }
    flush();
    return out.join('');
  };
  if (b) {
    const i = rest.indexOf(b.text);
    // the table has its own heading row and total: a "Charges:" line just above and a "Total …" line just below go
    const before = rest.slice(0, i).replace(/\n?[ \t]*Charges:?[ \t]*\n?$/i, '\n');
    const after = rest.slice(i + b.text.length).replace(/^[ \t]*\n?[ \t]*Total\b[^\n]*(\n|$)/i, '\n');
    out = para(before) + b.html + para(after);
  }
  else out = para(rest);
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.45;color:#1a202c">${out}</div>`;
}
