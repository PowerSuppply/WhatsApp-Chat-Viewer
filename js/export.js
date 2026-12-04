// Export a chat (or the filtered subset) as TXT, CSV, JSON or a standalone HTML page.
import { MSG } from './parser.js';
import { t, getLang, fmtDateTime, fmtTime, fmtDate } from './i18n.js';
import { tokenize, hrefFor } from './format.js';

function pad(n) { return String(n).padStart(2, '0'); }
function isoLocal(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Plain-text description of a message body, used by TXT/CSV. */
export function plainBody(m, ctx) {
  const text = m.text ? ctx.anonText(m.text) : '';
  switch (m.type) {
    case MSG.DELETED: return `[${t('deleted')}]`;
    case MSG.MEDIA:
    case MSG.OMITTED: {
      const tag = `[${t(`media_${m.media}`)}${m.file ? `: ${m.file}` : ''}]`;
      return text ? `${tag} ${text}` : tag;
    }
    case MSG.POLL: return `[${t('poll')}] ${text}\n${m.options.map((o) => `- ${o.text} (${o.votes})`).join('\n')}`;
    default: return text;
  }
}

export function toTxt(msgs, ctx) {
  return msgs.map((m) => {
    const who = m.s >= 0 ? `${ctx.name(m.s)}: ` : '';
    return `[${isoLocal(m.ts)}] ${who}${m.s >= 0 ? plainBody(m, ctx) : ctx.anonText(m.text)}`;
  }).join('\n') + '\n';
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(msgs, ctx) {
  const rows = [['date', 'time', 'sender', 'type', 'media', 'file', 'edited', 'text']];
  for (const m of msgs) {
    const d = isoLocal(m.ts).split(' ');
    rows.push([d[0], d[1], m.s >= 0 ? ctx.name(m.s) : '', m.type, m.media || '', m.file || '', m.edited ? '1' : '', m.s >= 0 ? plainBody(m, ctx) : ctx.anonText(m.text)]);
  }
  // BOM so Excel opens UTF-8 correctly.
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function toJson(msgs, ctx, title) {
  return JSON.stringify({
    title,
    exportedAt: new Date().toISOString(),
    participants: ctx.senders.map((_, i) => ctx.name(i)),
    messages: msgs.map((m) => {
      const o = { date: new Date(m.ts).toISOString(), sender: m.s >= 0 ? ctx.name(m.s) : null, type: m.type };
      if (m.text) o.text = ctx.anonText(m.text);
      if (m.media) o.media = m.media;
      if (m.file) o.file = m.file;
      if (m.edited) o.edited = true;
      if (m.options) o.options = m.options;
      return o;
    }),
  }, null, 2);
}

// ---- Standalone HTML ----------------------------------------------------------

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function tokensHtml(tokens) {
  return tokens.map((k) => {
    if (k.t === 'text') return esc(k.v);
    if (k.t === 'url') return `<a href="${esc(hrefFor(k.v))}" rel="noopener noreferrer">${esc(k.v)}</a>`;
    if (k.t === 'code') return `<pre>${esc(k.v)}</pre>`;
    if (k.t === 'mono') return `<code>${esc(k.v)}</code>`;
    const tag = { b: 'strong', i: 'em', s: 'del' }[k.t];
    return `<${tag}>${tokensHtml(k.c)}</${tag}>`;
  }).join('');
}

function textHtml(text) {
  return text.split('\n').map((l) => tokensHtml(tokenize(l))).join('<br>');
}

const HTML_CSS = `
:root{--bg:#efeae2;--in:#fff;--out:#d9fdd3;--text:#111b21;--muted:#667781;--sys:#ffffffd9}
@media (prefers-color-scheme:dark){:root{--bg:#0b141a;--in:#202c33;--out:#005c4b;--text:#e9edef;--muted:#8696a0;--sys:#182229}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{position:sticky;top:0;background:var(--in);padding:12px 16px;box-shadow:0 1px 3px #0002}
header h1{font-size:18px;margin:0}header p{margin:2px 0 0;color:var(--muted);font-size:13px}
main{max-width:860px;margin:0 auto;padding:12px 16px 40px}
.day,.sys{text-align:center;margin:12px 0}.day span,.sys span{display:inline-block;background:var(--sys);color:var(--muted);padding:5px 12px;border-radius:8px;font-size:12.5px;max-width:80%}
.m{display:flex;margin:2px 0}.m.first{margin-top:10px}.m.out{justify-content:flex-end}
.b{max-width:75%;background:var(--in);padding:6px 9px 6px;border-radius:8px;box-shadow:0 1px .5px #0002;overflow-wrap:anywhere;white-space:normal}
.out .b{background:var(--out)}.n{font-weight:600;font-size:13px;margin-bottom:2px}
.t{float:right;margin:6px 0 -4px 10px;font-size:11px;color:var(--muted)}
.chip{color:var(--muted);font-style:italic}pre,code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}pre{white-space:pre-wrap;margin:4px 0}
a{color:#027eb5}footer{text-align:center;color:var(--muted);font-size:12px;padding:20px}
@media print{header{position:static;box-shadow:none}.m{break-inside:avoid}}
`;

export function toHtml(msgs, ctx, title) {
  const out = [];
  let lastDay = '';
  let prevS = null;
  for (const m of msgs) {
    const day = fmtDate(m.ts);
    if (day !== lastDay) {
      out.push(`<div class="day"><span>${esc(day)}</span></div>`);
      lastDay = day;
      prevS = null;
    }
    if (m.s < 0) {
      out.push(`<div class="sys"><span>${esc(m.e2e ? `🔒 ${t('e2e')}` : ctx.anonText(m.text))}</span></div>`);
      prevS = null;
      continue;
    }
    const first = prevS !== m.s;
    prevS = m.s;
    const side = m.s === ctx.me ? 'out' : 'in';
    const name = first && side === 'in' ? `<div class="n" style="color:${ctx.nameColorHex(m.s)}">${esc(ctx.name(m.s))}</div>` : '';
    let body;
    if (m.type === MSG.TEXT) body = textHtml(ctx.anonText(m.text));
    else if (m.type === MSG.POLL) body = `<strong>📊 ${esc(ctx.anonText(m.text))}</strong><br>${m.options.map((o) => `${esc(o.text)} — ${o.votes}`).join('<br>')}`;
    else body = `<span class="chip">${esc(plainBody({ ...m, text: '' }, ctx))}</span>${m.text ? `<br>${textHtml(ctx.anonText(m.text))}` : ''}`;
    const edited = m.edited ? `${esc(t('edited'))} · ` : '';
    out.push(`<div class="m ${side}${first ? ' first' : ''}"><div class="b">${name}${body}<span class="t" title="${esc(fmtDateTime(m.ts))}">${edited}${esc(fmtTime(m.ts))}</span></div></div>`);
  }
  const range = msgs.length ? `${fmtDate(msgs[0].ts)} – ${fmtDate(msgs[msgs.length - 1].ts)} · ${t('messagesCount', { n: msgs.length })}` : '';
  return `<!DOCTYPE html>
<html lang="${getLang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${esc(title)}</title><style>${HTML_CSS}</style></head>
<body><header><h1>${esc(title)}</h1><p>${esc(range)}</p></header><main>
${out.join('\n')}
</main><footer>${esc(t('appName'))}</footer></body></html>`;
}

export function download(content, fileName, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function safeFileName(s) {
  return (s || 'chat').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(0, 80).trim() || 'chat';
}
