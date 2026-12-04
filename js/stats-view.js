// Statistics panel: tiles, per-person share, monthly timeline, weekday x hour heatmap.
// Plain DOM + SVG, no chart library.
import { h } from './render.js';
import { t, fmtNumber, fmtDate, fmtDateShort, fmtDuration, fmtMonth } from './i18n.js';

const SVG = 'http://www.w3.org/2000/svg';
const MAX_SERIES = 8;

function svg(tag, attrs) {
  const el = document.createElementNS(SVG, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

function tile(label, value, sub, onClick) {
  const el = h(onClick ? 'button' : 'div', 'tile');
  if (onClick) { el.type = 'button'; el.addEventListener('click', onClick); }
  el.appendChild(h('div', 'tile-label', label));
  el.appendChild(h('div', 'tile-value', value));
  if (sub) el.appendChild(h('div', 'tile-sub', sub));
  return el;
}

function section(title, hint) {
  const s = h('section', 'stat-section');
  s.appendChild(h('h3', null, title));
  if (hint) s.appendChild(h('p', 'hint', hint));
  return s;
}

/** Series slots: the 7 biggest senders keep their colour, the rest fold into "Others". */
function seriesFor(stats, name) {
  const people = stats.senders
    .map((p, i) => ({ ...p, i, label: name(i) }))
    .filter((p) => p.messages > 0)
    .sort((a, b) => b.messages - a.messages);
  if (people.length <= MAX_SERIES) return people.map((p) => ({ ...p, color: `var(--p${(p.i % 8) + 1})` }));
  const head = people.slice(0, MAX_SERIES - 1).map((p) => ({ ...p, color: `var(--p${(p.i % 8) + 1})` }));
  const rest = people.slice(MAX_SERIES - 1);
  head.push({ label: t('sOthers'), messages: rest.reduce((a, p) => a + p.messages, 0), color: 'var(--muted-series)', others: true });
  return head;
}

function shareBar(stats, name) {
  const wrap = h('div', 'share');
  const series = seriesFor(stats, name);
  const bar = h('div', 'share-bar');
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', series.map((s) => `${s.label} ${Math.round((s.messages / stats.total) * 100)}%`).join(', '));
  for (const s of series) {
    const seg = h('div', 'share-seg');
    seg.style.flexGrow = String(s.messages);
    seg.style.background = s.color;
    seg.dataset.tip = `${s.label}: ${fmtNumber(s.messages)} (${((s.messages / stats.total) * 100).toFixed(1)}%)`;
    bar.appendChild(seg);
  }
  wrap.appendChild(bar);
  const legend = h('ul', 'legend');
  for (const s of series) {
    const li = h('li');
    const sw = h('span', 'swatch');
    sw.style.background = s.color;
    li.appendChild(sw);
    li.appendChild(h('span', null, `${s.label} · ${Math.round((s.messages / stats.total) * 100)}%`));
    legend.appendChild(li);
  }
  wrap.appendChild(legend);
  return wrap;
}

function personTable(stats, name) {
  const table = h('table', 'stat-table');
  const head = h('tr');
  for (const k of ['sPerson', 'sMessages', 'sShare', 'sWords', 'sMedia', 'sEmojis', 'sLinks', 'sStarts', 'sReply']) head.appendChild(h('th', null, t(k)));
  const thead = h('thead');
  thead.appendChild(head);
  table.appendChild(thead);
  const tbody = h('tbody');
  stats.senders
    .map((p, i) => ({ ...p, i }))
    .filter((p) => p.messages)
    .sort((a, b) => b.messages - a.messages)
    .forEach((p) => {
      const tr = h('tr');
      const td = h('td', 'person');
      const sw = h('span', 'swatch');
      sw.style.background = `var(--p${(p.i % 8) + 1})`;
      td.appendChild(sw);
      td.appendChild(h('span', null, name(p.i)));
      tr.appendChild(td);
      const cells = [
        fmtNumber(p.messages),
        `${((p.messages / stats.total) * 100).toFixed(1)}%`,
        fmtNumber(p.words),
        fmtNumber(p.media),
        fmtNumber(p.emojis),
        fmtNumber(p.links),
        fmtNumber(p.starts),
        fmtDuration(p.medianReply),
      ];
      for (const c of cells) tr.appendChild(h('td', 'num', c));
      tbody.appendChild(tr);
    });
  table.appendChild(tbody);
  const scroll = h('div', 'table-scroll');
  scroll.appendChild(table);
  return scroll;
}

function timeline(stats) {
  const data = stats.timeline;
  const W = Math.max(320, data.length * 14);
  const H = 160;
  const pad = { l: 36, r: 8, t: 8, b: 24 };
  const max = Math.max(1, ...data.map((d) => d.count));
  const step = (W - pad.l - pad.r) / data.length;
  const bw = Math.max(2, step - 2); // 2px surface gap between bars
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': t('sTimeline') });
  s.style.minWidth = `${Math.min(W, 1400)}px`;

  // Recessive gridlines at 0, 50%, 100%.
  for (const f of [0, 0.5, 1]) {
    const y = pad.t + (H - pad.t - pad.b) * (1 - f);
    s.appendChild(svg('line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, class: 'grid' }));
    const lbl = svg('text', { x: pad.l - 6, y: y + 4, class: 'axis', 'text-anchor': 'end' });
    lbl.textContent = fmtNumber(Math.round(max * f));
    s.appendChild(lbl);
  }
  data.forEach((d, i) => {
    const x = pad.l + i * step + (step - bw) / 2;
    const bh = ((H - pad.t - pad.b) * d.count) / max;
    const y = H - pad.b - bh;
    const [yy, mm] = d.month.split('-').map(Number);
    const label = fmtMonth(new Date(yy, mm - 1, 1));
    if (d.count) {
      const r = Math.min(4, bw / 2, bh);
      // Rounded top, square baseline.
      const path = `M${x},${H - pad.b}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${H - pad.b}Z`;
      s.appendChild(svg('path', { d: path, class: 'bar' }));
    }
    // Hit target wider/taller than the mark.
    const hit = svg('rect', { x: pad.l + i * step, y: pad.t, width: step, height: H - pad.t - pad.b, class: 'hit' });
    hit.dataset.tip = `${label}: ${fmtNumber(d.count)}`;
    s.appendChild(hit);
    if (mm === 1 || i === 0) {
      const tx = svg('text', { x: x + bw / 2, y: H - 6, class: 'axis', 'text-anchor': i === 0 ? 'start' : 'middle' });
      tx.textContent = String(yy);
      s.appendChild(tx);
    }
  });
  const wrap = h('div', 'chart-scroll');
  wrap.appendChild(s);
  return wrap;
}

function heatmap(stats) {
  const days = t('weekdays').split(',');
  const max = Math.max(1, ...stats.heat.flat());
  const grid = h('div', 'heatmap');
  grid.setAttribute('role', 'img');
  grid.setAttribute('aria-label', t('sHeatmapHint'));
  grid.appendChild(h('div'));
  for (let hr = 0; hr < 24; hr++) grid.appendChild(h('div', 'hm-hour', hr % 3 === 0 ? String(hr) : ''));
  stats.heat.forEach((row, d) => {
    grid.appendChild(h('div', 'hm-day', days[d]));
    row.forEach((v, hr) => {
      const c = h('div', 'hm-cell');
      const step = v === 0 ? 0 : Math.min(5, 1 + Math.floor((v / max) * 5));
      c.classList.add(`hm-${step}`);
      c.dataset.tip = `${days[d]} ${String(hr).padStart(2, '0')}:00 — ${fmtNumber(v)}`;
      grid.appendChild(c);
    });
  });
  const scale = h('div', 'hm-scale');
  scale.appendChild(h('span', null, '0'));
  for (let i = 0; i <= 5; i++) scale.appendChild(h('span', `hm-cell hm-${i}`));
  scale.appendChild(h('span', null, fmtNumber(max)));
  const wrap = h('div', 'heatmap-wrap');
  wrap.appendChild(grid);
  wrap.appendChild(scale);
  return wrap;
}

function chips(list, cls) {
  const ul = h('ul', `chips ${cls || ''}`);
  for (const [k, v] of list) {
    const li = h('li');
    li.appendChild(h('span', 'chip-key', k));
    li.appendChild(h('span', 'chip-val', fmtNumber(v)));
    ul.appendChild(li);
  }
  return ul;
}

export function summaryText(stats, name, title) {
  const lines = [
    `📊 ${title}`,
    `${t('sMessages')}: ${fmtNumber(stats.total)}`,
    stats.first ? `${fmtDate(stats.first)} → ${fmtDate(stats.last)} (${fmtNumber(stats.activeDays)} ${t('sActiveDays')})` : '',
    stats.streak.length ? `${t('sStreak')}: ${t('sStreakDays', { n: stats.streak.length })}` : '',
    '',
    ...seriesFor(stats, name).map((s) => `• ${s.label}: ${fmtNumber(s.messages)} (${Math.round((s.messages / stats.total) * 100)}%)`),
    '',
    stats.topEmojis.length ? `${t('sTopEmojis')}: ${stats.topEmojis.slice(0, 5).map(([e]) => e).join(' ')}` : '',
  ];
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n').trim();
}

/**
 * @param {object} stats
 * @param {{name:(i:number)=>string, title:string, jumpToMessage:(id:number)=>void, jumpToDate:(ts:number)=>void, toast:(s:string)=>void}} api
 */
export function renderStats(stats, api) {
  const root = h('div', 'stats');
  if (!stats.total) {
    root.appendChild(h('p', 'hint', t('nothingHere')));
    return root;
  }
  const words = stats.senders.reduce((a, p) => a + p.words, 0);
  const media = stats.senders.reduce((a, p) => a + p.media, 0);

  const tiles = h('div', 'tiles');
  tiles.appendChild(tile(t('sMessages'), fmtNumber(stats.total)));
  tiles.appendChild(tile(t('sDays'), fmtNumber(stats.spanDays), `${fmtNumber(stats.activeDays)} ${t('sActiveDays')}`));
  tiles.appendChild(tile(t('sWords'), fmtNumber(words)));
  tiles.appendChild(tile(t('sMedia'), fmtNumber(media)));
  if (stats.streak.length) {
    tiles.appendChild(tile(t('sStreak'), t('sStreakDays', { n: stats.streak.length }), `${fmtDateShort(stats.streak.from)} → ${fmtDateShort(stats.streak.to)}`, () => api.jumpToDate(stats.streak.from)));
  }
  if (stats.busiest) {
    tiles.appendChild(tile(t('sBusiest'), fmtDateShort(stats.busiest.date), t('messagesCount', { n: fmtNumber(stats.busiest.count) }), () => api.jumpToDate(stats.busiest.date)));
  }
  if (stats.longest) {
    tiles.appendChild(tile(t('sLongest'), api.name(stats.longest.s), t('sChars', { n: fmtNumber(stats.longest.length) }), () => api.jumpToMessage(stats.longest.id)));
  }
  root.appendChild(tiles);

  const copy = h('button', 'btn small', t('sCopy'));
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(summaryText(stats, api.name, api.title));
      api.toast(t('sCopied'));
    } catch { /* clipboard not available */ }
  });
  root.appendChild(copy);

  const per = section(t('sPerPerson'));
  per.appendChild(shareBar(stats, api.name));
  per.appendChild(personTable(stats, api.name));
  root.appendChild(per);

  if (stats.timeline.length > 1) {
    const tl = section(t('sTimeline'));
    tl.appendChild(timeline(stats));
    root.appendChild(tl);
  }

  const hm = section(t('sHeatmap'), t('sHeatmapHint'));
  hm.appendChild(heatmap(stats));
  root.appendChild(hm);

  if (stats.topEmojis.length) {
    const e = section(t('sTopEmojis'));
    e.appendChild(chips(stats.topEmojis, 'emoji-chips'));
    root.appendChild(e);
  }
  if (stats.topWords.length) {
    const w = section(t('sTopWords'));
    w.appendChild(chips(stats.topWords));
    root.appendChild(w);
  }
  return root;
}
