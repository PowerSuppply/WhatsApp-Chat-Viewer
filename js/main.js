// App controller: wires the UI to the parser engine, virtual list and panels.
import { MSG, titleFromFileName, matchHeader } from './parser.js';
import { normalize, findMatches, makeAnonymizer, extractUrls } from './format.js';
import { readZip, findChatEntry, isZip, mimeFor } from './zip.js';
import { createEngine } from './engine.js';
import { VirtualList } from './virtual-list.js';
import { renderMessage, renderDay, h, initials, senderColor } from './render.js';
import { renderStats } from './stats-view.js';
import { renderGallery, visualMedia } from './gallery.js';
import { toTxt, toCsv, toJson, toHtml, download, safeFileName } from './export.js';
import * as store from './storage.js';
import { demoChat, stressChat } from './demo.js';
import {
  t, setLang, getLang, LANGS, translateDom, fmtDayLabel, fmtDateTime, fmtNumber, fmtBytes, fmtDateShort,
} from './i18n.js';

const $ = (id) => document.getElementById(id);
const DAY = 86400000;
// Readable name colours used in the standalone HTML export (light theme).
const NAME_HEX = ['#1b64be', '#c4501b', '#00866b', '#a86f00', '#c2386f', '#007a14', '#5a3dd1', '#c9302f'];

const state = {
  chat: null,          // {messages, senders, stats, title, format}
  file: null,          // original File/Blob (for saving)
  savedId: null,
  me: -1,
  anonymize: false,
  filter: { sender: -1, kind: 'all', from: null, to: null },
  rows: new Int32Array(0), // >=0 message id, <0 day separator for message -(v+1)
  msgRow: new Int32Array(0),
  dayKeys: null,
  search: { q: '', norm: '', hits: [], cur: -1, seq: 0 },
};

let engine = createEngine();
let media = null;
let ctx = null;
let list = null;
let lightboxList = [];
let lightboxIndex = 0;

// ---------------------------------------------------------------------------
// Small UI helpers
// ---------------------------------------------------------------------------

let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function showProgress(text, frac) {
  $('progress').hidden = false;
  $('progress-text').textContent = text;
  $('progress-bar').style.width = `${Math.round((frac || 0) * 100)}%`;
}
function hideProgress() {
  $('progress').hidden = true;
}

function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'light' || mode === 'dark') root.dataset.theme = mode;
  else delete root.dataset.theme;
  localStorage.setItem('wcv.theme', mode);
}
function currentTheme() {
  return localStorage.getItem('wcv.theme') || 'system';
}

function myNames() {
  try { return JSON.parse(localStorage.getItem('wcv.myNames') || '[]'); } catch { return []; }
}
function rememberMyName(name) {
  const names = myNames().filter((n) => n !== name);
  names.unshift(name);
  localStorage.setItem('wcv.myNames', JSON.stringify(names.slice(0, 10)));
}

// ---------------------------------------------------------------------------
// Media store (ZIP entries -> object URLs, created lazily and cached)
// ---------------------------------------------------------------------------

function createMediaStore(entries) {
  const byName = new Map();
  for (const e of entries.values()) byName.set(e.baseName, e);
  const urls = new Map();
  return {
    size: byName.size,
    get: (name) => byName.get(name) || null,
    url(name) {
      if (!urls.has(name)) {
        const e = byName.get(name);
        const p = e ? e.getBlob(mimeFor(name)).then((b) => URL.createObjectURL(b)) : Promise.reject(new Error('missing'));
        p.catch(() => {});
        urls.set(name, p);
      }
      return urls.get(name);
    },
    dispose() {
      for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u), () => {});
      urls.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

async function openFile(file, opts = {}) {
  try {
    showProgress(t('reading'), 0);
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    let text;
    let entries = null;
    let title = titleFromFileName(file.name);
    if (isZip(head)) {
      showProgress(t('unzipping'), 0.05);
      entries = await readZip(file);
      const chat = findChatEntry(entries);
      if (!chat) throw new Error(t('noChatInZip'));
      text = await chat.text();
      // The transcript inside the ZIP is named after the chat ("WhatsApp Chat with Ana.txt").
      const inner = titleFromFileName(chat.baseName);
      if (inner && (!title || /whatsapp|chat|conversa/i.test(chat.baseName))) title = inner;
    } else {
      text = await file.text();
    }
    await openText(text, { ...opts, title, entries, file });
  } catch (err) {
    hideProgress();
    console.error(err);
    toast(err.message && !/^ZIP/.test(err.message) ? err.message : t('readError'));
  }
}

async function openText(text, { title, entries = null, file = null, savedId = null, me = null } = {}) {
  showProgress(t('parsing'), 0.1);
  const res = await engine.parse(text, (p) => showProgress(t('parsing'), 0.1 + p * 0.85));
  if (!res.messages.some((m) => m.s >= 0)) {
    hideProgress();
    toast(t('noMessages'));
    return;
  }
  media?.dispose();
  media = entries ? createMediaStore(entries) : null;
  const participants = res.senders;
  state.chat = { ...res, title: title || participants.slice(0, 3).join(', ') };
  state.file = file || new File([text], `${safeFileName(state.chat.title)}.txt`, { type: 'text/plain' });
  state.savedId = savedId || null;
  state.filter = { sender: -1, kind: 'all', from: null, to: null };
  state.search = { q: '', norm: '', hits: [], cur: -1, seq: 0 };
  state.dayKeys = new Int32Array(res.messages.length);
  res.messages.forEach((m, i) => {
    const d = new Date(m.ts);
    state.dayKeys[i] = d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
  });

  // Who am I? Saved choice > a name you picked in another chat > ask.
  const known = myNames();
  let meIdx = me != null && me < participants.length ? me : participants.findIndex((n) => known.includes(n));
  state.me = meIdx;
  $('me-banner').hidden = meIdx >= 0 || me === -1;
  renderMeChoices();

  showChatView();
  hideProgress();
  rebuild({ toBottom: true });
  if (location.hash !== '#chat') history.pushState({ chat: true }, '', '#chat');
}

// ---------------------------------------------------------------------------
// Chat view
// ---------------------------------------------------------------------------

function nameOf(i) {
  return state.anonymize ? t('person', { n: i + 1 }) : state.chat.senders[i];
}

function buildCtx() {
  const c = state.chat;
  const anon = state.anonymize ? makeAnonymizer(c.senders, (i) => t('person', { n: i + 1 })) : (s) => s;
  const s = state.search;
  ctx = {
    me: state.me,
    isGroup: c.senders.length > 2,
    name: nameOf,
    anonText: anon,
    media,
    query: s.norm,
    currentHit: s.cur >= 0 ? s.hits[s.cur] : -1,
    senders: c.senders,
    nameColorHex: (i) => NAME_HEX[i % 8],
  };
}

function isFiltering() {
  const f = state.filter;
  return f.sender >= 0 || f.kind !== 'all' || f.from != null || f.to != null;
}

function passes(m) {
  const f = state.filter;
  if (f.sender >= 0 && m.s !== f.sender) return false;
  if (f.from != null && m.ts < f.from) return false;
  if (f.to != null && m.ts >= f.to + DAY) return false;
  switch (f.kind) {
    case 'text': return m.type === MSG.TEXT && m.s >= 0;
    case 'media': return m.type === MSG.MEDIA || m.type === MSG.OMITTED;
    case 'links': return !!m.text && extractUrls(m.text).length > 0;
    case 'deleted': return m.type === MSG.DELETED;
    case 'poll': return m.type === MSG.POLL;
    default: return true;
  }
}

function buildRows() {
  const { messages } = state.chat;
  const filtering = isFiltering();
  const rows = [];
  const msgRow = new Int32Array(messages.length).fill(-1);
  let lastDay = -1;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (filtering && !passes(m)) continue;
    const dk = state.dayKeys[i];
    if (dk !== lastDay) { rows.push(-(i + 1)); lastDay = dk; }
    msgRow[i] = rows.length;
    rows.push(i);
  }
  state.rows = Int32Array.from(rows);
  state.msgRow = msgRow;
  const shown = rows.filter((v) => v >= 0).length;
  $('f-count').textContent = filtering ? t('filteredCount', { n: fmtNumber(shown), total: fmtNumber(messages.length) }) : '';
  $('search-filters').classList.toggle('active', filtering);
}

function charsPerLine() {
  const w = $('scroller').clientWidth || 800;
  return Math.max(20, Math.floor((Math.min(w * 0.75, 640) - 24) / 7.6));
}

function estimate(i) {
  const v = state.rows[i];
  if (v < 0) return 44;
  const m = state.chat.messages[v];
  if (m.s < 0) return 38;
  let hgt = 30;
  if (m.type === MSG.MEDIA && media?.get(m.file)) {
    hgt += m.media === 'audio' ? 50 : m.media === 'sticker' ? 160 : m.media === 'image' || m.media === 'gif' || m.media === 'video' ? 270 : 60;
  } else if (m.type === MSG.MEDIA || m.type === MSG.OMITTED) hgt += 26;
  if (m.type === MSG.POLL) hgt += 40 + m.options.length * 36;
  if (m.text) {
    const cpl = estimate.cpl;
    let lines = 0;
    for (const l of m.text.split('\n')) lines += Math.max(1, Math.ceil(l.length / cpl));
    hgt += lines * 20;
  }
  return hgt;
}

function isFirstOfRun(i) {
  const v = state.rows[i];
  const pv = i > 0 ? state.rows[i - 1] : -1;
  if (pv < 0) return true;
  const m = state.chat.messages[v];
  const p = state.chat.messages[pv];
  return p.s !== m.s || p.s < 0;
}

function renderRow(i) {
  const v = state.rows[i];
  if (v < 0) return renderDay(state.chat.messages[-(v + 1)].ts);
  return renderMessage(state.chat.messages[v], ctx, isFirstOfRun(i));
}

function rebuild({ toBottom = false, keepAnchor = false } = {}) {
  const anchorId = keepAnchor && list ? rowMessageId(list.firstVisible ?? 0) : null;
  buildCtx();
  buildRows();
  estimate.cpl = charsPerLine();
  if (!list) {
    list = new VirtualList($('scroller'), { estimate, render: renderRow, onScroll: onListScroll });
  }
  list.setCount(state.rows.length);
  if (anchorId != null) jumpToMessage(anchorId, { flash: false, align: 'start' });
  else if (toBottom) list.scrollToBottom();
}

function rowMessageId(row) {
  const v = state.rows[row];
  if (v === undefined) return null;
  return v < 0 ? -(v + 1) : v;
}

function refreshRows() {
  buildCtx();
  list?.refresh();
}

let pillTimer = 0;
function onListScroll(first) {
  const id = rowMessageId(first);
  const pill = $('date-pill');
  if (id != null && state.chat) {
    pill.textContent = fmtDayLabel(state.chat.messages[id].ts);
    pill.classList.add('show');
    clearTimeout(pillTimer);
    pillTimer = setTimeout(() => pill.classList.remove('show'), 1200);
  }
  const s = $('scroller');
  $('btn-bottom').classList.toggle('show', s.scrollHeight - s.scrollTop - s.clientHeight > 600);
  $('btn-top').classList.toggle('show', s.scrollTop > 1500);
}

function jumpToMessage(id, { flash = true, align = 'center' } = {}) {
  if (state.msgRow[id] < 0) {
    clearFilters(false);
  }
  const row = state.msgRow[id];
  if (row < 0) return;
  list.scrollToIndex(row, align);
  if (flash) {
    setTimeout(() => {
      const el = list.getNode(row);
      if (el) {
        el.classList.remove('flash');
        void el.offsetWidth;
        el.classList.add('flash');
      }
    }, 180);
  }
}

function jumpToDate(ts) {
  const msgs = state.chat.messages;
  let lo = 0;
  let hi = msgs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (msgs[mid].ts < ts) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < msgs.length; i++) {
    const row = state.msgRow[i];
    if (row >= 0) {
      list.scrollToIndex(Math.max(0, state.rows[row - 1] < 0 ? row - 1 : row), 'start');
      return;
    }
  }
  list.scrollToBottom();
}

function showChatView() {
  $('home').hidden = true;
  $('chat').hidden = false;
  $('brand').hidden = true;
  $('btn-back').hidden = false;
  $('chat-head').hidden = false;
  $('chat-actions').hidden = false;
  updateHeader();
  fillSenderFilter();
  const msgs = state.chat.messages;
  const iso = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  for (const id of ['jump-date', 'f-from', 'f-to']) {
    $(id).min = iso(msgs[0].ts);
    $(id).max = iso(msgs[msgs.length - 1].ts);
    if (id !== 'jump-date') $(id).value = '';
  }
}

function updateHeader() {
  const c = state.chat;
  const title = state.anonymize ? t('appName') : c.title;
  $('chat-title').textContent = title;
  const names = c.senders.map((_, i) => nameOf(i));
  $('chat-sub').textContent = c.senders.length > 2
    ? `${t('participants', { n: c.senders.length })} · ${t('messagesCount', { n: fmtNumber(c.stats.total) })}`
    : `${names.join(', ')} · ${t('messagesCount', { n: fmtNumber(c.stats.total) })}`;
  const av = $('avatar');
  av.textContent = c.senders.length > 2 ? '👥' : initials(title);
  av.style.background = senderColor(Math.abs([...title].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % 8);
  document.title = `${title} · ${t('appName')}`;
}

function closeChat() {
  closePanel();
  closeSearch();
  closeLightbox();
  media?.dispose();
  media = null;
  state.chat = null;
  state.file = null;
  if (list) list.setCount(0);
  $('home').hidden = false;
  $('chat').hidden = true;
  $('brand').hidden = false;
  $('btn-back').hidden = true;
  $('chat-head').hidden = true;
  $('chat-actions').hidden = true;
  document.title = t('appName');
  // Release worker memory held for search.
  engine = createEngine();
  refreshSaved();
}

function renderMeChoices() {
  const box = $('me-choices');
  box.replaceChildren();
  const c = state.chat;
  const order = c.senders.map((_, i) => i).sort((a, b) => c.stats.senders[b].messages - c.stats.senders[a].messages);
  for (const i of order.slice(0, 8)) {
    const b = h('button', 'chip-btn', nameOf(i));
    b.type = 'button';
    b.addEventListener('click', () => setMe(i));
    box.appendChild(b);
  }
}

function setMe(i) {
  state.me = i;
  if (i >= 0 && !state.anonymize) rememberMyName(state.chat.senders[i]);
  $('me-banner').hidden = true;
  if (state.savedId) store.updateMeta(state.savedId, { me: i }).catch(() => {});
  refreshRows();
}

// ---------------------------------------------------------------------------
// Search & filters
// ---------------------------------------------------------------------------

function openSearch() {
  if (!state.chat) return;
  $('searchbar').hidden = false;
  $('search-input').focus();
  $('search-input').select();
}

function closeSearch() {
  $('searchbar').hidden = true;
  $('filter-row').hidden = true;
  $('search-filters').setAttribute('aria-expanded', 'false');
  if (state.search.q) {
    state.search = { q: '', norm: '', hits: [], cur: -1, seq: state.search.seq + 1 };
    $('search-input').value = '';
    updateSearchCount();
    if (state.chat) refreshRows();
  }
}

let searchTimer = 0;
function onSearchInput() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => runSearch($('search-input').value), 180);
}

async function runSearch(q) {
  const s = state.search;
  const seq = ++s.seq;
  s.q = q;
  s.norm = normalize(q.trim());
  if (!s.norm) {
    s.hits = [];
    s.cur = -1;
    updateSearchCount();
    refreshRows();
    return;
  }
  const ids = await engine.search(q);
  if (seq !== state.search.seq) return;
  s.hits = ids.filter((id) => state.msgRow[id] >= 0);
  // Start from the match closest to what is on screen (searching "up" like the app).
  const here = rowMessageId(list.firstVisible ?? 0) ?? 0;
  let cur = -1;
  for (let k = s.hits.length - 1; k >= 0; k--) if (s.hits[k] <= here + 30) { cur = k; break; }
  s.cur = s.hits.length ? (cur >= 0 ? cur : 0) : -1;
  updateSearchCount();
  refreshRows();
  if (s.cur >= 0) jumpToMessage(s.hits[s.cur], { flash: false });
  if (!$('panel').hidden && $('panel').dataset.kind === 'results') showResults();
}

function stepSearch(dir) {
  const s = state.search;
  if (!s.hits.length) return;
  s.cur = (s.cur + dir + s.hits.length) % s.hits.length;
  updateSearchCount();
  refreshRows();
  jumpToMessage(s.hits[s.cur], { flash: false });
}

function updateSearchCount() {
  const s = state.search;
  const el = $('search-count');
  if (!s.norm) el.textContent = '';
  else if (!s.hits.length) el.textContent = t('noResults');
  else el.textContent = t('resultsCount', { i: fmtNumber(s.cur + 1), n: fmtNumber(s.hits.length) });
}

function fillSenderFilter() {
  const sel = $('f-sender');
  sel.replaceChildren();
  const all = h('option', null, t('allSenders'));
  all.value = '-1';
  sel.appendChild(all);
  state.chat.senders.forEach((_, i) => {
    const o = h('option', null, nameOf(i));
    o.value = String(i);
    sel.appendChild(o);
  });
  sel.value = String(state.filter.sender);
}

function dateInputToTs(v) {
  if (!v) return null;
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

function onFilterChange() {
  state.filter = {
    sender: +$('f-sender').value,
    kind: $('f-kind').value,
    from: dateInputToTs($('f-from').value),
    to: dateInputToTs($('f-to').value),
  };
  rebuild({ toBottom: true });
  if (state.search.norm) runSearch(state.search.q);
}

function clearFilters(doRebuild = true) {
  $('f-sender').value = '-1';
  $('f-kind').value = 'all';
  $('f-from').value = '';
  $('f-to').value = '';
  state.filter = { sender: -1, kind: 'all', from: null, to: null };
  if (doRebuild) {
    rebuild({ toBottom: true });
    if (state.search.norm) runSearch(state.search.q);
  } else {
    buildRows();
    list.setCount(state.rows.length, { keepScroll: true });
  }
}

function snippet(m) {
  const text = ctx.anonText(m.text || m.file || '');
  const r = findMatches(text, state.search.norm)[0];
  const el = h('span', 'snippet');
  if (!r) { el.textContent = text.slice(0, 120); return el; }
  const start = Math.max(0, r[0] - 50);
  const end = Math.min(text.length, r[1] + 70);
  el.appendChild(document.createTextNode((start > 0 ? '…' : '') + text.slice(start, r[0])));
  el.appendChild(h('mark', null, text.slice(r[0], r[1])));
  el.appendChild(document.createTextNode(text.slice(r[1], end) + (end < text.length ? '…' : '')));
  return el;
}

function showResults() {
  const s = state.search;
  const body = h('div', 'results');
  if (!s.norm) body.appendChild(h('p', 'hint', t('searchPlaceholder')));
  else if (!s.hits.length) body.appendChild(h('p', 'hint', t('noResults')));
  else {
    const LIMIT = 500;
    body.appendChild(h('p', 'hint', `${t('resultsCount', { i: fmtNumber(Math.min(LIMIT, s.hits.length)), n: fmtNumber(s.hits.length) })}`));
    const ul = h('ul', 'result-list');
    s.hits.slice(-LIMIT).reverse().forEach((id) => {
      const m = state.chat.messages[id];
      const li = h('li');
      const b = h('button', 'result');
      b.type = 'button';
      const top = h('span', 'result-top');
      top.appendChild(h('strong', null, m.s >= 0 ? nameOf(m.s) : ''));
      top.appendChild(h('span', 'hint', fmtDateTime(m.ts)));
      b.appendChild(top);
      b.appendChild(snippet(m));
      b.addEventListener('click', () => {
        s.cur = s.hits.indexOf(id);
        updateSearchCount();
        refreshRows();
        jumpToMessage(id, { flash: false });
        if (window.matchMedia('(max-width: 800px)').matches) closePanel();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    body.appendChild(ul);
  }
  openPanel('results', t('results'), body);
}

// ---------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------

function openPanel(kind, title, content) {
  const p = $('panel');
  p.dataset.kind = kind;
  $('panel-title').textContent = title;
  $('panel-body').replaceChildren(content);
  p.hidden = false;
  document.body.classList.add('panel-open');
  closeMenu();
}

function closePanel() {
  $('panel').hidden = true;
  $('panel-body').replaceChildren();
  document.body.classList.remove('panel-open');
}

function filteredMessages() {
  const out = [];
  for (const v of state.rows) if (v >= 0) out.push(state.chat.messages[v]);
  return out;
}

const panelApi = () => ({
  name: nameOf,
  title: state.anonymize ? t('appName') : state.chat.title,
  media,
  toast,
  jumpToMessage: (id) => { jumpToMessage(id); if (window.matchMedia('(max-width: 800px)').matches) closePanel(); },
  jumpToDate: (ts) => { jumpToDate(ts); if (window.matchMedia('(max-width: 800px)').matches) closePanel(); },
  openMedia,
});

function showStats() {
  openPanel('stats', t('stats'), renderStats(state.chat.stats, panelApi()));
}

function showGallery() {
  openPanel('gallery', t('gallery'), renderGallery(state.chat.messages, panelApi()));
}

function field(labelText, control, hint) {
  const wrap = h('label', 'field');
  wrap.appendChild(h('span', 'field-label', labelText));
  wrap.appendChild(control);
  if (hint) wrap.appendChild(h('span', 'hint', hint));
  return wrap;
}

function select(options, value, onChange) {
  const sel = h('select');
  for (const [v, label] of options) {
    const o = h('option', null, label);
    o.value = String(v);
    sel.appendChild(o);
  }
  sel.value = String(value);
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

function showSettings() {
  const body = h('div', 'form');
  const c = state.chat;
  if (c) {
    body.appendChild(field(t('whoAreYou'), select([[-1, t('nobody')], ...c.senders.map((_, i) => [i, nameOf(i)])], state.me, (v) => setMe(+v)), t('whoAreYouHint')));
    const chk = h('input');
    chk.type = 'checkbox';
    chk.checked = state.anonymize;
    chk.addEventListener('change', () => {
      state.anonymize = chk.checked;
      updateHeader();
      fillSenderFilter();
      renderMeChoices();
      refreshRows();
    });
    const row = h('label', 'check');
    row.appendChild(chk);
    row.appendChild(h('span', null, t('anonymize')));
    body.appendChild(row);
    body.appendChild(h('p', 'hint', t('anonymizeHint')));
  }
  body.appendChild(field(t('theme'), select([['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]], currentTheme(), applyTheme)));
  body.appendChild(field(t('language'), select(Object.entries(LANGS), getLang(), (v) => {
    setLang(v);
    translateDom();
    if (state.chat) { updateHeader(); fillSenderFilter(); renderMeChoices(); refreshRows(); updateSearchCount(); }
    showSettings();
  })));
  body.appendChild(h('p', 'hint small', t('shortcuts')));
  openPanel('settings', t('settings'), body);
}

function showDatePanel() {
  const body = h('div', 'form');
  const input = h('input');
  input.type = 'date';
  const msgs = state.chat.messages;
  const iso = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  input.min = iso(msgs[0].ts);
  input.max = iso(msgs[msgs.length - 1].ts);
  input.value = input.min;
  body.appendChild(field(t('jumpToDate'), input));
  const go = h('button', 'btn primary', t('goToMessage'));
  go.type = 'button';
  go.addEventListener('click', () => {
    const ts = dateInputToTs(input.value);
    if (ts == null) return;
    closePanel();
    jumpToDate(ts);
  });
  body.appendChild(go);
  openPanel('date', t('jumpToDate'), body);
}

function showExport() {
  const body = h('div', 'form');
  const filtering = isFiltering();
  const filtered = filtering ? filteredMessages() : null;
  let scope = filtering ? 'filtered' : 'all';
  if (filtering) {
    const sel = select([['filtered', t('exportFiltered', { n: fmtNumber(filtered.length) })], ['all', t('exportAll')]], scope, (v) => { scope = v; });
    body.appendChild(field(t('exportScope'), sel));
  }
  if (state.anonymize) body.appendChild(h('p', 'note', t('exportAnonNote')));
  body.appendChild(h('span', 'field-label', t('exportFormat')));
  const base = safeFileName(state.anonymize ? 'chat' : state.chat.title);
  const msgs = () => (scope === 'filtered' ? filtered : state.chat.messages);
  const title = state.anonymize ? t('appName') : state.chat.title;
  const formats = [
    ['fmtPdf', 'fmtPdfHint', () => printChat(msgs())],
    ['fmtHtml', 'fmtHtmlHint', () => download(toHtml(msgs(), ctx, title), `${base}.html`, 'text/html')],
    ['fmtTxt', null, () => download(toTxt(msgs(), ctx), `${base}.txt`, 'text/plain;charset=utf-8')],
    ['fmtCsv', null, () => download(toCsv(msgs(), ctx), `${base}.csv`, 'text/csv;charset=utf-8')],
    ['fmtJson', null, () => download(toJson(msgs(), ctx, title), `${base}.json`, 'application/json')],
  ];
  const grid = h('div', 'export-grid');
  for (const [label, hint, fn] of formats) {
    const b = h('button', 'export-btn');
    b.type = 'button';
    b.appendChild(h('strong', null, t(label)));
    if (hint) b.appendChild(h('span', 'hint', t(hint)));
    b.addEventListener('click', fn);
    grid.appendChild(b);
  }
  body.appendChild(grid);
  openPanel('export', t('export'), body);
}

async function showSave() {
  const body = h('div', 'form');
  body.appendChild(h('p', 'hint', t('saveHint')));
  const id = await store.fingerprint(state.file).catch(() => null);
  if (id && await store.hasChat(id).catch(() => false)) {
    state.savedId = id;
    body.appendChild(h('p', 'note', t('alreadySaved')));
    openPanel('save', t('saveOnDevice'), body);
    return;
  }
  const pw = h('input');
  pw.type = 'password';
  pw.autocomplete = 'new-password';
  body.appendChild(field(t('passwordOptional'), pw));
  const btn = h('button', 'btn primary', t('save'));
  btn.type = 'button';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      state.savedId = await store.saveChat(state.file, {
        title: state.chat.title,
        fileName: state.file.name,
        count: state.chat.stats.total,
        me: state.me,
        hasMedia: !!media,
      }, pw.value || undefined);
      toast(t('saved'));
      closePanel();
    } catch (e) {
      console.error(e);
      toast(t('saveError'));
      btn.disabled = false;
    }
  });
  body.appendChild(btn);
  openPanel('save', t('saveOnDevice'), body);
}

// ---------------------------------------------------------------------------
// Print / PDF
// ---------------------------------------------------------------------------

async function printChat(msgs) {
  if (msgs.length > 5000 && !confirm(t('bigPrint', { n: fmtNumber(msgs.length) }))) return;
  const root = $('print-root');
  root.replaceChildren();
  const head = h('header', 'print-head');
  head.appendChild(h('h1', null, state.anonymize ? t('appName') : state.chat.title));
  if (msgs.length) head.appendChild(h('p', null, `${fmtDateTime(msgs[0].ts)} – ${fmtDateTime(msgs[msgs.length - 1].ts)} · ${t('messagesCount', { n: fmtNumber(msgs.length) })}`));
  root.appendChild(head);
  const pctx = { ...ctx, query: '', currentHit: -1, eager: true };
  let lastDay = -1;
  let prev = null;
  const frag = document.createDocumentFragment();
  for (const m of msgs) {
    const dk = state.dayKeys[m.id];
    if (dk !== lastDay) { frag.appendChild(renderDay(m.ts)); lastDay = dk; prev = null; }
    frag.appendChild(renderMessage(m, pctx, !prev || prev.s !== m.s || prev.s < 0));
    prev = m;
  }
  root.appendChild(frag);
  showProgress(t('reading'), 0.5);
  const imgs = [...root.querySelectorAll('img')];
  await Promise.race([
    Promise.all(imgs.map((im) => (im.complete && im.src ? null : new Promise((r) => { im.onload = im.onerror = r; })))),
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  hideProgress();
  document.body.classList.add('printing');
  window.print();
}
window.addEventListener('afterprint', () => {
  document.body.classList.remove('printing');
  $('print-root').replaceChildren();
});

// ---------------------------------------------------------------------------
// Lightbox
// ---------------------------------------------------------------------------

function openMedia(id) {
  const m = state.chat.messages[id];
  if (m.media === 'video' || m.media === 'audio') { jumpToMessage(id); return; }
  lightboxList = visualMedia(state.chat.messages, media);
  lightboxIndex = Math.max(0, lightboxList.findIndex((x) => x.id === id));
  $('lightbox').hidden = false;
  showLightboxItem();
}

function showLightboxItem() {
  const m = lightboxList[lightboxIndex];
  if (!m) return;
  const img = $('lb-img');
  img.removeAttribute('src');
  media.url(m.file).then((u) => {
    img.src = u;
    $('lb-download').href = u;
  });
  $('lb-download').download = m.file;
  img.alt = m.text || m.file;
  $('lb-info').textContent = `${nameOf(m.s)} · ${fmtDateTime(m.ts)} · ${lightboxIndex + 1}/${lightboxList.length}`;
  $('lb-prev').disabled = lightboxIndex === 0;
  $('lb-next').disabled = lightboxIndex >= lightboxList.length - 1;
}

function closeLightbox() {
  $('lightbox').hidden = true;
  $('lb-img').removeAttribute('src');
}

// ---------------------------------------------------------------------------
// Home: saved chats
// ---------------------------------------------------------------------------

async function refreshSaved() {
  let chats = [];
  try { chats = await store.listChats(); } catch { /* IndexedDB unavailable (private mode) */ }
  const ul = $('saved-list');
  ul.replaceChildren();
  $('saved').hidden = !chats.length;
  for (const c of chats) {
    const li = h('li', 'saved-item');
    const info = h('div', 'saved-info');
    const title = h('strong', null, `${c.encrypted ? '🔒 ' : ''}${c.title}`);
    if (c.encrypted) title.title = t('locked');
    info.appendChild(title);
    info.appendChild(h('span', 'hint', `${t('messagesCount', { n: fmtNumber(c.count || 0) })} · ${fmtBytes(c.size)} · ${fmtDateShort(c.savedAt)}`));
    li.appendChild(info);
    const actions = h('div', 'saved-actions');
    const pw = h('input');
    pw.type = 'password';
    pw.hidden = true;
    pw.placeholder = t('enterPassword');
    pw.setAttribute('aria-label', t('enterPassword'));
    const open = h('button', 'btn small primary', t('open'));
    open.type = 'button';
    const doOpen = async () => {
      if (c.encrypted && pw.hidden) { pw.hidden = false; pw.focus(); return; }
      try {
        showProgress(t('reading'), 0);
        const { file, meta } = await store.loadChat(c.id, pw.value);
        await openFile(file, { savedId: c.id, me: meta.me ?? null });
      } catch (e) {
        hideProgress();
        toast(e.message === 'WRONG_PASSWORD' ? t('wrongPassword') : t('readError'));
      }
    };
    open.addEventListener('click', doOpen);
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') doOpen(); });
    const del = h('button', 'btn small', t('delete'));
    del.type = 'button';
    del.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await store.deleteChat(c.id);
      refreshSaved();
    });
    actions.append(pw, open, del);
    li.appendChild(actions);
    ul.appendChild(li);
  }
}

// ---------------------------------------------------------------------------
// Menu, keyboard, drag & drop, paste
// ---------------------------------------------------------------------------

function toggleMenu(force) {
  const m = $('menu');
  const open = force ?? m.hidden;
  m.hidden = !open;
  $('btn-menu').setAttribute('aria-expanded', String(open));
  if (open) m.querySelector('button')?.focus();
}
function closeMenu() { toggleMenu(false); }

function looksLikeChat(text) {
  return text.split(/\r?\n/, 20).some((l) => matchHeader(l));
}

function bind() {
  $('file-input').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) openFile(f);
    e.target.value = '';
  });
  $('btn-demo').addEventListener('click', () => {
    const d = demoChat(getLang());
    openText(d.text, { title: d.title });
  });
  $('btn-back').addEventListener('click', () => (location.hash === '#chat' ? history.back() : closeChat()));
  window.addEventListener('popstate', () => { if (state.chat && location.hash !== '#chat') closeChat(); });

  $('btn-theme').addEventListener('click', () => {
    const order = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(currentTheme()) + 1) % 3];
    applyTheme(next);
    toast(`${t('theme')}: ${t(`theme${next[0].toUpperCase()}${next.slice(1)}`)}`);
  });

  $('btn-search').addEventListener('click', openSearch);
  $('search-input').addEventListener('input', onSearchInput);
  $('search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(searchTimer);
      if (normalize($('search-input').value.trim()) !== state.search.norm) runSearch($('search-input').value);
      else stepSearch(e.shiftKey ? -1 : 1);
    }
  });
  $('search-prev').addEventListener('click', () => stepSearch(-1));
  $('search-next').addEventListener('click', () => stepSearch(1));
  $('search-close').addEventListener('click', closeSearch);
  $('search-list').addEventListener('click', showResults);
  $('search-filters').addEventListener('click', () => {
    const row = $('filter-row');
    row.hidden = !row.hidden;
    $('search-filters').setAttribute('aria-expanded', String(!row.hidden));
  });
  for (const id of ['f-sender', 'f-kind', 'f-from', 'f-to']) $(id).addEventListener('change', onFilterChange);
  $('f-clear').addEventListener('click', () => clearFilters());

  $('jump-date').addEventListener('change', (e) => {
    const ts = dateInputToTs(e.target.value);
    if (ts != null) jumpToDate(ts);
  });
  $('jump-date').addEventListener('click', (e) => { try { e.target.showPicker(); } catch { /* not supported */ } });

  $('btn-gallery').addEventListener('click', showGallery);
  $('btn-stats').addEventListener('click', showStats);
  $('chat-head').addEventListener('click', showStats);
  $('btn-menu').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
  $('menu').addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    closeMenu();
    if (a === 'export') showExport();
    else if (a === 'save') showSave();
    else if (a === 'settings') showSettings();
    else if (a === 'gallery') showGallery();
    else if (a === 'date') showDatePanel();
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#menu')) closeMenu(); });
  $('panel-close').addEventListener('click', closePanel);
  $('me-dismiss').addEventListener('click', () => { $('me-banner').hidden = true; });
  $('btn-bottom').addEventListener('click', () => list.scrollToBottom());
  $('btn-top').addEventListener('click', () => list.scrollToTop());

  $('scroller').addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) openMedia(+open.dataset.open);
    const doc = e.target.closest('a.doc');
    if (doc && doc.getAttribute('href') === '#') e.preventDefault();
  });

  $('lb-close').addEventListener('click', closeLightbox);
  $('lb-prev').addEventListener('click', () => { if (lightboxIndex > 0) { lightboxIndex--; showLightboxItem(); } });
  $('lb-next').addEventListener('click', () => { if (lightboxIndex < lightboxList.length - 1) { lightboxIndex++; showLightboxItem(); } });
  $('lb-goto').addEventListener('click', () => { const m = lightboxList[lightboxIndex]; closeLightbox(); closePanel(); jumpToMessage(m.id); });
  $('lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLightbox(); });

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'f' && state.chat) {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape') {
      if (!$('lightbox').hidden) closeLightbox();
      else if (!$('menu').hidden) closeMenu();
      else if (!$('panel').hidden) closePanel();
      else if (!$('searchbar').hidden) closeSearch();
    } else if (!$('lightbox').hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      $(e.key === 'ArrowLeft' ? 'lb-prev' : 'lb-next').click();
    }
  });

  // Drag & drop anywhere.
  let dragDepth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; $('drop-overlay').hidden = false; } });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop-overlay').hidden = true; } });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    $('drop-overlay').hidden = true;
    const f = e.dataTransfer.files[0];
    if (f) openFile(f);
  });

  // Paste a chat (text or file) on the home screen.
  document.addEventListener('paste', (e) => {
    if (state.chat || e.target.closest?.('input, textarea')) return;
    const f = e.clipboardData?.files?.[0];
    if (f) { openFile(f); return; }
    const text = e.clipboardData?.getData('text');
    if (text && looksLikeChat(text)) openText(text, { title: '' });
  });

  // Global tooltip for charts ([data-tip]).
  const tip = $('tooltip');
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
  });
  document.addEventListener('pointermove', (e) => {
    if (tip.hidden) return;
    const x = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 12);
    const y = e.clientY - tip.offsetHeight - 12;
    tip.style.transform = `translate(${Math.max(8, x)}px, ${y < 8 ? e.clientY + 16 : y}px)`;
  });

  window.addEventListener('resize', () => {
    if (!state.chat) return;
    const cpl = charsPerLine();
    if (cpl !== estimate.cpl) estimate.cpl = cpl;
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function boot() {
  document.documentElement.lang = getLang();
  applyTheme(currentTheme());
  translateDom();
  bind();
  refreshSaved();
  if (location.hash === '#chat') history.replaceState(null, '', location.pathname + location.search);

  const params = new URLSearchParams(location.search);
  if (params.has('demo')) $('btn-demo').click();
  const stress = +params.get('stress');
  if (stress > 0) {
    const d = stressChat(Math.min(stress, 2_000_000));
    openText(d.text, { title: d.title });
  }
}

boot();
