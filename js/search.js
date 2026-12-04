// Accent- and case-insensitive full-text search over messages.
import { normalize } from './format.js';

/** Returns a function query -> array of matching message ids (ascending). */
export function createSearcher(messages) {
  let index = null; // lazily built normalized texts
  return (query) => {
    const q = normalize(query.trim());
    if (!q) return [];
    if (!index) index = messages.map((m) => normalize(searchableText(m)));
    const hits = [];
    for (let i = 0; i < index.length; i++) if (index[i].includes(q)) hits.push(i);
    return hits;
  };
}

export function searchableText(m) {
  let s = m.text || '';
  if (m.file) s += ' ' + m.file;
  if (m.options) s += ' ' + m.options.map((o) => o.text).join(' ');
  return s;
}
