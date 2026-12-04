// DOM builders for chat rows. Never uses innerHTML with chat content.
import { MSG } from './parser.js';
import { tokenize, findMatches, hrefFor, emojiOnlyCount } from './format.js';
import { t, fmtTime, fmtDateTime, fmtDayLabel, fmtBytes } from './i18n.js';

export function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

export const MEDIA_ICON = {
  image: '📷', video: '🎞️', audio: '🎤', sticker: '💟', gif: '👾', document: '📄', contact: '👤', file: '📎',
};

/** Series colour (charts, avatars). */
export function senderColor(i) {
  return `var(--p${(i % 8) + 1})`;
}

/** Readable text colour for a sender's name inside bubbles. */
export function nameColor(i) {
  return `var(--n${(i % 8) + 1})`;
}

export function initials(name) {
  const parts = name.replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '#';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// ---- Formatted text --------------------------------------------------------

function appendText(parent, text, ctx) {
  const ranges = ctx.query ? findMatches(text, ctx.query) : [];
  if (!ranges.length) { parent.appendChild(document.createTextNode(text)); return; }
  let pos = 0;
  for (const [a, b] of ranges) {
    if (a > pos) parent.appendChild(document.createTextNode(text.slice(pos, a)));
    parent.appendChild(h('mark', null, text.slice(a, b)));
    pos = b;
  }
  if (pos < text.length) parent.appendChild(document.createTextNode(text.slice(pos)));
}

const TAGS = { b: 'strong', i: 'em', s: 'del' };

function appendTokens(parent, tokens, ctx) {
  for (const tok of tokens) {
    if (tok.t === 'text') appendText(parent, tok.v, ctx);
    else if (tok.t === 'url') {
      const a = h('a');
      a.href = hrefFor(tok.v);
      a.target = '_blank';
      a.rel = 'noopener noreferrer nofollow';
      appendText(a, tok.v, ctx);
      parent.appendChild(a);
    } else if (tok.t === 'code') {
      const pre = h('pre');
      appendText(pre, tok.v.replace(/^\n|\n$/g, ''), ctx);
      parent.appendChild(pre);
    } else if (tok.t === 'mono') {
      const c = h('code');
      appendText(c, tok.v, ctx);
      parent.appendChild(c);
    } else {
      const el = h(TAGS[tok.t]);
      appendTokens(el, tok.c, ctx);
      parent.appendChild(el);
    }
  }
}

export function formattedText(text, ctx, cls = 'text') {
  const div = h('div', cls);
  const lines = text.split('\n');
  // "> quote" lines are rendered as a block quote, like the app.
  let quote = null;
  lines.forEach((line, n) => {
    if (/^>\s?/.test(line)) {
      if (!quote) { quote = h('blockquote'); div.appendChild(quote); } else quote.appendChild(document.createTextNode('\n'));
      appendTokens(quote, tokenize(line.replace(/^>\s?/, '')), ctx);
      return;
    }
    quote = null;
    if (n > 0 && div.lastChild && div.lastChild.nodeName !== 'BLOCKQUOTE') div.appendChild(document.createTextNode('\n'));
    appendTokens(div, tokenize(line), ctx);
  });
  return div;
}

// ---- Media -----------------------------------------------------------------

function mediaLabel(kind) {
  return t(`media_${kind}`) || t('media_file');
}

function mediaPlaceholder(m, missing) {
  const box = h('div', 'media-chip');
  box.appendChild(h('span', 'media-icon', MEDIA_ICON[m.media] || MEDIA_ICON.file));
  const label = h('span', 'media-label', m.file && missing ? m.file : mediaLabel(m.media));
  box.appendChild(label);
  if (missing || m.type === MSG.OMITTED) box.appendChild(h('span', 'media-note', t('notIncluded')));
  return box;
}

function attachMedia(bubble, m, ctx) {
  const entry = m.file ? ctx.media?.get(m.file) : null;
  if (!entry) {
    bubble.appendChild(mediaPlaceholder(m, m.type === MSG.MEDIA));
    return;
  }
  const kind = m.media;
  if (kind === 'image' || kind === 'sticker' || kind === 'gif') {
    const wrap = h('button', `media-box ${kind}`);
    wrap.type = 'button';
    wrap.dataset.open = m.id;
    wrap.setAttribute('aria-label', mediaLabel(kind));
    const img = h('img');
    img.alt = mediaLabel(kind);
    img.decoding = 'async';
    img.loading = ctx.eager ? 'eager' : 'lazy';
    ctx.media.url(m.file).then((u) => { img.src = u; }).catch(() => wrap.replaceWith(mediaPlaceholder(m, true)));
    wrap.appendChild(img);
    bubble.appendChild(wrap);
    if (kind === 'sticker') bubble.classList.add('sticker');
  } else if (kind === 'video') {
    const v = h('video', 'media-video');
    v.controls = true;
    v.preload = 'metadata';
    v.playsInline = true;
    ctx.media.url(m.file).then((u) => { v.src = u; }).catch(() => v.replaceWith(mediaPlaceholder(m, true)));
    bubble.appendChild(v);
  } else if (kind === 'audio') {
    const a = h('audio', 'media-audio');
    a.controls = true;
    a.preload = 'none';
    ctx.media.url(m.file).then((u) => { a.src = u; }).catch(() => a.replaceWith(mediaPlaceholder(m, true)));
    bubble.appendChild(a);
  } else {
    const link = h('a', 'doc');
    link.download = m.file;
    link.appendChild(h('span', 'doc-icon', MEDIA_ICON[kind] || MEDIA_ICON.file));
    const info = h('span', 'doc-info');
    info.appendChild(h('span', 'doc-name', m.file));
    info.appendChild(h('span', 'doc-size', `${fmtBytes(entry.size)} · ${m.file.split('.').pop().toUpperCase()}`));
    link.appendChild(info);
    link.href = '#';
    ctx.media.url(m.file).then((u) => { link.href = u; });
    bubble.appendChild(link);
  }
}

function poll(m, ctx) {
  const box = h('div', 'poll');
  box.appendChild(h('div', 'poll-label', `📊 ${t('poll')}`));
  box.appendChild(formattedText(m.text, ctx, 'poll-q'));
  const total = m.options.reduce((a, o) => a + o.votes, 0) || 1;
  for (const o of m.options) {
    const row = h('div', 'poll-opt');
    const top = h('div', 'poll-opt-top');
    top.appendChild(formattedText(o.text, ctx, 'poll-opt-text'));
    top.appendChild(h('span', 'poll-votes', String(o.votes)));
    row.appendChild(top);
    const bar = h('div', 'poll-bar');
    const fill = h('div', 'poll-fill');
    fill.style.width = `${(o.votes / total) * 100}%`;
    bar.appendChild(fill);
    row.appendChild(bar);
    box.appendChild(row);
  }
  return box;
}

// ---- Rows ------------------------------------------------------------------

export function renderDay(ts) {
  const row = h('div', 'day');
  row.appendChild(h('span', null, fmtDayLabel(ts)));
  return row;
}

export function renderSystem(m, ctx) {
  const row = h('div', 'sys');
  const span = h('span');
  if (m.e2e) {
    span.classList.add('e2e');
    span.textContent = `🔒 ${t('e2e')}`;
  } else {
    appendText(span, ctx.anonText(m.text), ctx);
  }
  row.appendChild(span);
  return row;
}

/**
 * @param {object} m       message
 * @param {object} ctx     render context (see main.js)
 * @param {boolean} first  first message of a run by the same sender
 */
export function renderMessage(m, ctx, first) {
  if (m.s < 0) return renderSystem(m, ctx);
  const out = m.s === ctx.me;
  const row = h('div', `msg ${out ? 'out' : 'in'}${first ? ' first' : ''}`);
  row.dataset.id = m.id;
  if (ctx.currentHit === m.id) row.classList.add('hit');
  const bubble = h('div', 'bubble');
  row.appendChild(bubble);

  if (!out && first && (ctx.isGroup || ctx.me < 0)) {
    const name = h('div', 'name', ctx.name(m.s));
    name.style.color = nameColor(m.s);
    bubble.appendChild(name);
  }

  const text = m.text ? ctx.anonText(m.text) : '';
  switch (m.type) {
    case MSG.DELETED:
      bubble.classList.add('deleted');
      bubble.appendChild(h('div', 'text', `🚫 ${t('deleted')}`));
      break;
    case MSG.MEDIA:
    case MSG.OMITTED:
      bubble.classList.add('has-media');
      attachMedia(bubble, m, ctx);
      if (text) bubble.appendChild(formattedText(text, ctx));
      break;
    case MSG.POLL:
      bubble.appendChild(poll({ ...m, text }, ctx));
      break;
    default: {
      const n = emojiOnlyCount(text);
      if (n && n <= 3) bubble.classList.add(`emoji-${n}`);
      bubble.appendChild(formattedText(text, ctx));
    }
  }

  const meta = h('span', 'meta');
  if (m.edited) meta.appendChild(h('span', 'edited', t('edited')));
  const time = h('time', null, fmtTime(m.ts));
  time.dateTime = new Date(m.ts).toISOString();
  time.title = fmtDateTime(m.ts);
  meta.appendChild(time);
  bubble.appendChild(meta);
  return row;
}
