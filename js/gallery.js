// Gallery panel: media grid, links list and documents, like "Chat info" in the app.
import { MSG } from './parser.js';
import { extractUrls, hrefFor } from './format.js';
import { h, MEDIA_ICON } from './render.js';
import { t, fmtDateShort, fmtBytes } from './i18n.js';

const PAGE = 90;
const VISUAL = new Set(['image', 'video', 'gif', 'sticker']);

export function collect(messages, media) {
  const visual = [];
  const docs = [];
  const links = [];
  for (const m of messages) {
    if (m.type === MSG.MEDIA && media?.get(m.file)) {
      if (VISUAL.has(m.media)) visual.push(m);
      else docs.push(m);
    }
    if (m.text && m.type !== MSG.DELETED) for (const u of extractUrls(m.text)) links.push({ url: u, m });
  }
  return { visual: visual.reverse(), docs: docs.reverse(), links: links.reverse() };
}

function meta(m, api) {
  return `${api.name(m.s)} · ${fmtDateShort(m.ts)}`;
}

function mediaGrid(list, api) {
  const wrap = h('div');
  const grid = h('div', 'gallery-grid');
  wrap.appendChild(grid);
  let shown = 0;
  const more = h('button', 'btn small', t('loadMore'));
  more.type = 'button';
  const page = () => {
    for (const m of list.slice(shown, shown + PAGE)) {
      const cell = h('button', `g-cell ${m.media}`);
      cell.type = 'button';
      cell.title = meta(m, api);
      cell.addEventListener('click', () => api.openMedia(m.id));
      if (m.media === 'video') {
        const v = h('video');
        v.muted = true;
        v.preload = 'metadata';
        api.media.url(m.file).then((u) => { v.src = `${u}#t=0.1`; });
        cell.appendChild(v);
        cell.appendChild(h('span', 'g-badge', '▶'));
      } else {
        const img = h('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.alt = t(`media_${m.media}`);
        api.media.url(m.file).then((u) => { img.src = u; });
        cell.appendChild(img);
      }
      grid.appendChild(cell);
    }
    shown += PAGE;
    more.hidden = shown >= list.length;
  };
  more.addEventListener('click', page);
  page();
  wrap.appendChild(more);
  return wrap;
}

function linkList(list, api) {
  const ul = h('ul', 'g-list');
  for (const { url, m } of list.slice(0, 2000)) {
    const li = h('li');
    const a = h('a', 'g-link', url);
    a.href = hrefFor(url);
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    li.appendChild(a);
    const row = h('div', 'g-meta');
    row.appendChild(h('span', null, meta(m, api)));
    const go = h('button', 'link-btn', t('goToMessage'));
    go.type = 'button';
    go.addEventListener('click', () => api.jumpToMessage(m.id));
    row.appendChild(go);
    li.appendChild(row);
    ul.appendChild(li);
  }
  return ul;
}

function docList(list, api) {
  const ul = h('ul', 'g-list');
  for (const m of list) {
    const entry = api.media.get(m.file);
    const li = h('li', 'g-doc');
    li.appendChild(h('span', 'doc-icon', MEDIA_ICON[m.media] || MEDIA_ICON.file));
    const info = h('div', 'doc-info');
    const a = h('a', 'doc-name', m.file);
    a.download = m.file;
    a.href = '#';
    api.media.url(m.file).then((u) => { a.href = u; });
    info.appendChild(a);
    const row = h('div', 'g-meta');
    row.appendChild(h('span', null, `${fmtBytes(entry.size)} · ${meta(m, api)}`));
    const go = h('button', 'link-btn', t('goToMessage'));
    go.type = 'button';
    go.addEventListener('click', () => api.jumpToMessage(m.id));
    row.appendChild(go);
    info.appendChild(row);
    li.appendChild(info);
    ul.appendChild(li);
  }
  return ul;
}

export function renderGallery(messages, api) {
  const data = collect(messages, api.media);
  const root = h('div', 'gallery');
  const tabs = h('div', 'tabs');
  tabs.setAttribute('role', 'tablist');
  const body = h('div', 'tab-body');
  const defs = [
    ['media', `${t('tabMedia')} (${data.visual.length})`, () => (data.visual.length ? mediaGrid(data.visual, api) : h('p', 'hint', api.media ? t('nothingHere') : t('noMediaZip')))],
    ['links', `${t('tabLinks')} (${data.links.length})`, () => (data.links.length ? linkList(data.links, api) : h('p', 'hint', t('nothingHere')))],
    ['docs', `${t('tabDocs')} (${data.docs.length})`, () => (data.docs.length ? docList(data.docs, api) : h('p', 'hint', api.media ? t('nothingHere') : t('noMediaZip')))],
  ];
  const select = (key) => {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.key === key));
    body.replaceChildren(defs.find((d) => d[0] === key)[2]());
  };
  for (const [key, label] of defs) {
    const b = h('button', 'tab', label);
    b.type = 'button';
    b.dataset.key = key;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => select(key));
    tabs.appendChild(b);
  }
  root.appendChild(tabs);
  root.appendChild(body);
  select(data.visual.length || !data.links.length ? 'media' : 'links');
  return root;
}

/** Media messages in chat order, for lightbox navigation. */
export function visualMedia(messages, media) {
  return messages.filter((m) => m.type === MSG.MEDIA && VISUAL.has(m.media) && m.media !== 'video' && media?.get(m.file));
}
