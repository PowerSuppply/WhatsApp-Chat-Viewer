// WhatsApp text formatting and text utilities. Pure: no DOM.
//
// tokenize("hola *mundo* https://x.com") ->
//   [{t:'text',v:'hola '},{t:'b',c:[{t:'text',v:'mundo'}]},{t:'text',v:' '},{t:'url',v:'https://x.com'}]

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)\]'»”’]/i;
const CODE_BLOCK = /```([\s\S]+?)```/;
const INLINE_CODE = /(^|[^\w`])`([^`\n]+)`(?![\w`])/;

// *bold*  _italic_  ~strike~ : the marker must hug non-space text and sit at a word boundary.
function styleRe(ch) {
  const e = ch === '*' ? '\\*' : ch;
  return new RegExp(`(^|[\\s\\p{P}\\p{S}])${e}(?=\\S)([^${e}\\n]*?\\S)${e}(?=$|[\\s\\p{P}\\p{S}])`, 'u');
}
const STYLES = [
  { t: 'b', re: styleRe('*') },
  { t: 'i', re: styleRe('_') },
  { t: 's', re: styleRe('~') },
];

function findEarliest(text) {
  let best = null;
  const consider = (t, m, start, len, inner) => {
    if (!m) return;
    if (!best || start < best.start) best = { t, start, len, inner };
  };
  let m = CODE_BLOCK.exec(text);
  if (m) consider('code', m, m.index, m[0].length, m[1]);
  m = URL_RE.exec(text);
  if (m) consider('url', m, m.index, m[0].length, m[0]);
  m = INLINE_CODE.exec(text);
  if (m) consider('mono', m, m.index + m[1].length, m[0].length - m[1].length, m[2]);
  for (const s of STYLES) {
    m = s.re.exec(text);
    if (m) consider(s.t, m, m.index + m[1].length, m[0].length - m[1].length, m[2]);
  }
  return best;
}

export function tokenize(text, depth = 0) {
  const out = [];
  let rest = text;
  while (rest) {
    const hit = depth > 4 ? null : findEarliest(rest);
    if (!hit) {
      out.push({ t: 'text', v: rest });
      break;
    }
    if (hit.start > 0) out.push({ t: 'text', v: rest.slice(0, hit.start) });
    if (hit.t === 'url' || hit.t === 'code' || hit.t === 'mono') out.push({ t: hit.t, v: hit.inner });
    else out.push({ t: hit.t, c: tokenize(hit.inner, depth + 1) });
    rest = rest.slice(hit.start + hit.len);
  }
  return out;
}

export function extractUrls(text) {
  const re = new RegExp(URL_RE.source, 'gi');
  return text.match(re) || [];
}

export function hrefFor(url) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

// --- Emoji-only messages are shown bigger, like in the app -----------------
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|⃣|\s)+$/u;
export function emojiOnlyCount(text) {
  if (!text || text.length > 40 || !EMOJI_ONLY.test(text)) return 0;
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
  if (!seg) return 1;
  let n = 0;
  for (const s of seg.segment(text.replace(/\s/g, ''))) if (s.segment) n++;
  return n;
}

// --- Accent/case-insensitive search ------------------------------------------

/** Lowercase and strip diacritics. Same length is NOT guaranteed. */
export function normalize(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Find occurrences of a normalized query inside `text`, returning ranges in the
 * ORIGINAL string so they can be highlighted.
 */
export function findMatches(text, normQuery) {
  if (!normQuery) return [];
  let norm = '';
  const map = []; // index in norm -> index in text
  let i = 0;
  for (const ch of text) {
    const n = normalize(ch);
    for (let k = 0; k < n.length; k++) map.push(i);
    norm += n;
    i += ch.length;
  }
  map.push(text.length);
  const ranges = [];
  let from = 0;
  for (;;) {
    const at = norm.indexOf(normQuery, from);
    if (at < 0) break;
    const start = map[at];
    const endN = at + normQuery.length;
    const end = endN < map.length - 1 ? map[endN] : text.length;
    ranges.push([start, Math.max(end, start + 1)]);
    from = endN;
  }
  return ranges;
}

// --- Anonymization -------------------------------------------------------------

const PHONE = /\+?\d[\d\s\-().]{6,}\d/g;
export function maskPhones(text) {
  return text.replace(PHONE, (m) => (m.replace(/\D/g, '').length >= 7 ? '•••• ••••' : m));
}

/** Build a function that replaces participant names (and phone numbers) in text. */
export function makeAnonymizer(senders, aliasFor) {
  const pairs = senders
    .map((name, i) => [name, aliasFor(i)])
    .filter(([n]) => n.length >= 3)
    .sort((a, b) => b[0].length - a[0].length);
  if (!pairs.length) return maskPhones;
  const esc = pairs.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(esc.join('|'), 'g');
  const table = new Map(pairs);
  return (text) => maskPhones(text.replace(re, (m) => table.get(m) || m));
}
