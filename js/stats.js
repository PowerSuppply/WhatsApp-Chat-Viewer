// Chat statistics. Pure: no DOM, runs in the worker or in Node.
import { MSG } from './parser.js';
import { extractUrls } from './format.js';

const STOPWORDS = new Set((
  // es
  'que de la el en y a los se no las por un una con para es lo del al me mi te si ya pero mas más le como yo tu tú eso esta este ' +
  'está estoy hay muy bien todo son fue ser sus nos o ha he hoy ahi ahí aqui aquí asi así algo cuando donde porque pues también tambien ' +
  'entonces solo sólo sí eh ah oh jaja jajaja jajajaja jeje xd ok vale bueno sea era les ese esa eres soy tengo tiene va voy vas ' +
  'qué cómo nada mucho poco estas estos esas esos mis tus unos unas otro otra hace hacer puedo puede creo dice dijo ver sé se ' +
  // en
  'the and to you it is i a of in that for me my on be was are have just so but not with this at what do your can like we all ' +
  'its it\'s im i\'m dont don\'t get if no yes ok okay lol haha hahaha oh will they them he she his her our about from out up ' +
  'one there know go how when would been had did then than too an or as by u ur ya yeah gonna want got ' +
  // pt
  'não nao um uma com para por mais mas eu você voce isso esse essa ele ela tá ta né ne kkk kkkk kkkkk rs ' +
  // generated placeholders
  'omitted omitido omitida multimedia null'
).split(/\s+/));

const EMOJI = /(?:\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|️)?(?:‍\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|️)?)*|\p{Regional_Indicator}{2})/gu;
const WORD = /[\p{L}][\p{L}\p{N}'’]*/gu;

const DAY = 86400000;
const CONVERSATION_GAP = 6 * 3600000;
const REPLY_WINDOW = 24 * 3600000;

function dayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
function monthKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function median(arr) {
  if (!arr.length) return null;
  const a = arr.slice().sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function top(map, n) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
}

export function computeStats(messages, senders) {
  const per = senders.map((name) => ({
    name, messages: 0, words: 0, chars: 0, media: 0, deleted: 0, emojis: 0, links: 0,
    starts: 0, replyTimes: [], medianReply: null, longest: 0,
  }));
  const byHour = new Array(24).fill(0);
  const byWeekday = new Array(7).fill(0); // Monday first
  const heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const byMonth = new Map();
  const byDay = new Map();
  const emojis = new Map();
  const words = new Map();
  const mediaKinds = new Map();
  let total = 0;
  let first = null;
  let last = null;
  let prev = null;
  let longest = null;

  for (const m of messages) {
    if (m.s < 0) continue;
    const p = per[m.s];
    total++;
    p.messages++;
    if (first === null) first = m.ts;
    last = m.ts;

    const d = new Date(m.ts);
    const wd = (d.getDay() + 6) % 7;
    const h = d.getHours();
    byHour[h]++;
    byWeekday[wd]++;
    heat[wd][h]++;
    const mk = monthKey(m.ts);
    byMonth.set(mk, (byMonth.get(mk) || 0) + 1);
    const dk = dayKey(m.ts);
    byDay.set(dk, (byDay.get(dk) || 0) + 1);

    if (!prev || m.ts - prev.ts >= CONVERSATION_GAP) p.starts++;
    else if (prev.s !== m.s && m.ts - prev.ts < REPLY_WINDOW && m.ts >= prev.ts) p.replyTimes.push(m.ts - prev.ts);
    prev = m;

    if (m.type === MSG.DELETED) { p.deleted++; continue; }
    if (m.type === MSG.MEDIA || m.type === MSG.OMITTED) {
      p.media++;
      mediaKinds.set(m.media, (mediaKinds.get(m.media) || 0) + 1);
    }
    const text = m.text || '';
    if (!text) continue;
    p.chars += text.length;
    if (text.length > p.longest) p.longest = text.length;
    if (!longest || text.length > longest.length) longest = { id: m.id, s: m.s, length: text.length };

    const urls = extractUrls(text);
    p.links += urls.length;
    const clean = urls.length ? urls.reduce((t, u) => t.replace(u, ' '), text) : text;

    const em = clean.match(EMOJI);
    if (em) {
      p.emojis += em.length;
      for (const e of em) emojis.set(e, (emojis.get(e) || 0) + 1);
    }
    const ws = clean.toLowerCase().match(WORD);
    if (ws) {
      p.words += ws.length;
      for (const w of ws) {
        if (w.length < 3 || STOPWORDS.has(w) || /^(?:ja|je|ha|ka|ks|rs)+[aj]?$/.test(w)) continue;
        words.set(w, (words.get(w) || 0) + 1);
      }
    }
  }

  for (const p of per) {
    p.medianReply = median(p.replyTimes);
    delete p.replyTimes;
  }

  // Streaks and busiest day.
  const days = [...byDay.keys()].sort((a, b) => a - b);
  let streak = { length: 0, from: null, to: null };
  let run = 0;
  let runStart = null;
  let prevDate = null;
  let busiest = null;
  for (const k of days) {
    const date = new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100);
    if (prevDate && Math.round((date - prevDate) / DAY) === 1) run++;
    else { run = 1; runStart = date; }
    if (run > streak.length) streak = { length: run, from: runStart.getTime(), to: date.getTime() };
    prevDate = date;
    const c = byDay.get(k);
    if (!busiest || c > busiest.count) busiest = { date: date.getTime(), count: c };
  }

  const months = [...byMonth.keys()].sort();
  // Fill gaps so the timeline is continuous.
  const timeline = [];
  if (months.length) {
    let [y, mo] = months[0].split('-').map(Number);
    const [ly, lm] = months[months.length - 1].split('-').map(Number);
    while (y < ly || (y === ly && mo <= lm)) {
      const key = `${y}-${String(mo).padStart(2, '0')}`;
      timeline.push({ month: key, count: byMonth.get(key) || 0 });
      mo++;
      if (mo > 12) { mo = 1; y++; }
    }
  }

  return {
    total,
    senders: per,
    first,
    last,
    activeDays: days.length,
    spanDays: first !== null ? Math.round((new Date(last).setHours(0, 0, 0, 0) - new Date(first).setHours(0, 0, 0, 0)) / DAY) + 1 : 0,
    byHour,
    byWeekday,
    heat,
    timeline,
    streak,
    busiest,
    longest,
    topEmojis: top(emojis, 15),
    topWords: top(words, 30),
    mediaKinds: top(mediaKinds, 20),
  };
}
