// WhatsApp chat export parser.
// Pure module: no DOM access, so it runs in the browser, in a Web Worker and in Node (tests).
//
// Supported:
//  - iOS     "[31/12/24, 22:30:15] Name: text"
//  - Android "31/12/24, 22:30 - Name: text"
//  - 12h / 24h clocks ("10:30 PM", "10:30 p. m.", "22:30"), with or without seconds
//  - D/M/Y, M/D/Y, Y-M-D with "/", "." or "-" separators (order detected from the whole file)
//  - multi-line messages, system messages, media placeholders in several languages,
//    attachments (exports "with media"), deleted / edited messages and polls.

export const MSG = {
  TEXT: 'text',
  SYSTEM: 'system',
  MEDIA: 'media',          // attachment present in the export (file name known)
  OMITTED: 'omitted',      // media not included in the export
  DELETED: 'deleted',
  POLL: 'poll',
};

// ---------------------------------------------------------------------------
// Line header detection
// ---------------------------------------------------------------------------

// Characters WhatsApp sprinkles in exports (direction marks, BOM, odd spaces).
const INVISIBLE = /[‎‏‪-‮⁦-⁩﻿]/g;
const ODD_SPACES = /[    ]/g;

// date, time, optional am/pm, then the rest of the line.
// iOS:     "[date, time] rest"   Android: "date, time - rest"
const DATE_TIME =
  '(\\d{1,4}[./-]\\d{1,2}[./-]\\d{1,4})' +            // date
  ',?\\s+' +
  '(\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?)' +             // time
  '(?:\\s*([ap]\\.?\\s?m\\.?))?';                     // am/pm marker
const HEADER_IOS = new RegExp('^\\[' + DATE_TIME + '\\]\\s*(.*)$', 'i');
const HEADER_ANDROID = new RegExp('^' + DATE_TIME + '\\s*[-–—]\\s+(.*)$', 'i');

export function normalizeLine(line) {
  return line.replace(ODD_SPACES, ' ');
}

/** Parse a header. Returns null when the line is a continuation line. */
export function matchHeader(rawLine) {
  const line = normalizeLine(rawLine).replace(/^[‎‏﻿]+/, '');
  const m = HEADER_IOS.exec(line) || HEADER_ANDROID.exec(line);
  if (!m) return null;
  return {
    date: m[1],
    time: m[2],
    ampm: m[3] ? m[3][0].toLowerCase() : null,
    // "PM" is the US style; "p. m." is used by Spanish-speaking locales (D/M/Y).
    usAmPm: m[3] ? !m[3].includes('.') : false,
    rest: m[4],
    ios: line[0] === '[',
  };
}

// ---------------------------------------------------------------------------
// Date order detection
// ---------------------------------------------------------------------------

function splitDate(s) {
  return s.split(/[./-]/).map((p) => p);
}

/**
 * Decide the date order from a sample of date strings.
 * Returns 'DMY', 'MDY' or 'YMD'.
 */
export function detectDateOrder(dates, usesAmPm = false) {
  let firstOver12 = false;
  let secondOver12 = false;
  for (const d of dates) {
    const p = splitDate(d);
    if (p[0].length === 4) return 'YMD';
    const a = +p[0];
    const b = +p[1];
    if (a > 12) firstOver12 = true;
    if (b > 12) secondOver12 = true;
  }
  if (firstOver12 && !secondOver12) return 'DMY';
  if (secondOver12 && !firstOver12) return 'MDY';
  if (firstOver12 && secondOver12) return 'DMY';

  // Ambiguous (every day <= 12). Pick the order whose dates go forward in time
  // most often; ties go to the 12h=US convention.
  const score = (order) => {
    let prev = -Infinity;
    let back = 0;
    for (const d of dates) {
      const t = toTimestamp(d, '0:00', null, order);
      if (t < prev) back++;
      prev = t;
    }
    return back;
  };
  const dmy = score('DMY');
  const mdy = score('MDY');
  if (dmy !== mdy) return dmy < mdy ? 'DMY' : 'MDY';
  return usesAmPm ? 'MDY' : 'DMY';
}

export function toTimestamp(date, time, ampm, order) {
  const p = splitDate(date).map(Number);
  let y, mo, d;
  if (order === 'YMD') [y, mo, d] = p;
  else if (order === 'MDY') [mo, d, y] = p;
  else [d, mo, y] = p;
  if (y < 100) y += 2000;

  const t = time.split(/[:.]/).map(Number);
  let h = t[0];
  const mi = t[1] || 0;
  const s = t[2] || 0;
  if (ampm === 'p' && h < 12) h += 12;
  if (ampm === 'a' && h === 12) h = 0;
  return new Date(y, mo - 1, d, h, mi, s).getTime();
}

// ---------------------------------------------------------------------------
// Message classification
// ---------------------------------------------------------------------------

// "<attached: 0001-PHOTO-2024.jpg>" (iOS, several languages)
const IOS_ATTACHMENT = /^<(?:attached|adjunto|anexo|anexado|pièce jointe|anhang|allegato|bijlage|ekli)\s*:\s*([^>]+)>\s*/i;
// "IMG-20240101-WA0001.jpg (file attached)" (Android, several languages)
const ANDROID_ATTACHMENT = /^(.+?\.[a-z0-9]{2,5})\s+\((?:file attached|archivo adjunto|arquivo anexado|fichier joint|datei angehängt|file allegato|bestand bijgevoegd|dosya ekli)\)\s*/i;

const OMITTED_WORDS = /(omitted|omitid|omis|omess|ocult|weggelassen|ausgeschlossen|absent|non incluso|weggelaten|dahil edilmedi)/i;
const MEDIA_OMITTED_GENERIC = /^<(?:media omitted|multimedia omitido|mídia oculta|medias omis|médias omis|medien ausgeschlossen|media omessi|media weggelaten)>$/i;

/** Classify the media kind from a word or a file name. */
export function mediaKindFrom(text) {
  const s = text.toLowerCase();
  if (/sticker|figurinha|autocollant|-stk-|\.webp$/.test(s)) return 'sticker';
  if (/\bgif\b|\.gif$/.test(s)) return 'gif';
  if (/vid|\.(mp4|3gp|mov|mkv|webm|avi)$/.test(s)) return 'video';
  if (/aud|voice|nota de voz|sprach|ptt|\.(opus|ogg|m4a|mp3|aac|wav|amr)$/.test(s)) return 'audio';
  if (/imag|imagem|photo|foto|bild|immagine|afbeelding|resim|\.(jpe?g|png|heic|bmp)$/.test(s)) return 'image';
  if (/contact|contacto|contato|kontakt|contatto|\.vcf$/.test(s)) return 'contact';
  if (/doc|pdf|\.(pdf|docx?|xlsx?|pptx?|txt|zip|rar|csv|apk)$/.test(s)) return 'document';
  return 'file';
}

const DELETED = [
  'this message was deleted', 'you deleted this message',
  'se eliminó este mensaje', 'eliminaste este mensaje', 'este mensaje fue eliminado',
  'mensagem apagada', 'você apagou esta mensagem', 'essa mensagem foi apagada',
  'ce message a été supprimé', 'vous avez supprimé ce message',
  'diese nachricht wurde gelöscht', 'du hast diese nachricht gelöscht',
  'questo messaggio è stato eliminato', 'hai eliminato questo messaggio',
];
const DELETED_SET = new Set(DELETED);

// "<This message was edited>" at the end of a message.
const EDITED_SUFFIX = /\s*<(?:this message was edited|se editó este mensaje\.?|mensagem editada|ce message a été modifié|diese nachricht wurde bearbeitet|questo messaggio è stato modificato|edited|editado)>\s*$/i;

const POLL_HEAD = /^(?:poll|encuesta|enquete|sondage|umfrage|sondaggio)\s*:\s*$/i;
const POLL_OPTION = /^(?:option|opción|opcion|opção|opcao|choix|option|opzione)\s*:\s*(.*?)\s*\((\d+)[^)]*\)\s*$/i;

const LOCATION = /^(?:location|ubicación|localização|position|standort|posizione)\s*:/i;

const E2E = /(end-to-end encrypted|cifrado de extremo a extremo|cifrados de extremo a extremo|criptografia de ponta a ponta|chiffrés de bout en bout|ende-zu-ende-verschlüsselt|crittografia end-to-end)/i;

// Text strongly suggesting a system line that happened to contain ": ".
function looksLikeSystemSender(name) {
  return name.length > 60 || /["“”«»]/.test(name) || /^\s*$/.test(name);
}

/**
 * Turn the body of a message (already joined with \n) into a typed record.
 * `hadMark` is true when the iOS export prefixed the text with U+200E, which it
 * does for media and system notices but never for typed text.
 */
export function classifyBody(body, hadMark) {
  const out = { type: MSG.TEXT, text: body, edited: false };

  const edited = EDITED_SUFFIX.exec(body);
  if (edited) {
    out.edited = true;
    out.text = body = body.slice(0, edited.index);
  }

  const trimmed = body.trim();
  const lower = trimmed.toLowerCase();

  if (DELETED_SET.has(lower.replace(/[.\s]+$/, ''))) {
    out.type = MSG.DELETED;
    out.text = '';
    return out;
  }

  let m = IOS_ATTACHMENT.exec(trimmed) || ANDROID_ATTACHMENT.exec(trimmed);
  if (m) {
    out.type = MSG.MEDIA;
    out.file = m[1].trim();
    out.media = mediaKindFrom(out.file);
    out.text = trimmed.slice(m[0].length).trim();
    return out;
  }

  if (MEDIA_OMITTED_GENERIC.test(trimmed)) {
    out.type = MSG.OMITTED;
    out.media = 'file';
    out.text = '';
    return out;
  }

  // "image omitted", "imagen omitida", "doc.pdf • 3 pages document omitted", "null"
  const firstLine = trimmed.split('\n', 1)[0];
  if (firstLine.length <= 120 && OMITTED_WORDS.test(firstLine) && (hadMark || firstLine.length <= 40 || /omit|omis|ocult/i.test(firstLine.slice(-20)))) {
    out.type = MSG.OMITTED;
    out.media = mediaKindFrom(firstLine);
    out.text = trimmed.slice(firstLine.length).trim();
    return out;
  }

  const lines = trimmed.split('\n');
  if (lines.length >= 3 && POLL_HEAD.test(lines[0])) {
    const options = [];
    for (const l of lines.slice(2)) {
      const o = POLL_OPTION.exec(l.trim());
      if (o) options.push({ text: o[1], votes: +o[2] });
    }
    if (options.length) {
      out.type = MSG.POLL;
      out.text = lines[1].trim();
      out.options = options;
      return out;
    }
  }

  return out;
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * @param {string} text  Full contents of the exported .txt
 * @param {object} [opts]
 * @param {(fraction:number)=>void} [opts.onProgress]
 * @returns {{messages: object[], senders: string[], dateOrder: string, format: string}}
 */
export function parseChat(text, opts = {}) {
  const onProgress = opts.onProgress || (() => {});
  const lines = text.split(/\r\n|\r|\n/);

  // Pass 1: find headers.
  const raw = []; // {date,time,ampm,rest,lines:[]}
  let current = null;
  let bracketed = 0;
  let amPmCount = 0;
  const step = Math.max(1, Math.floor(lines.length / 50));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h = matchHeader(line);
    if (h) {
      if (/^\s*[‎‏﻿]*\[/.test(line)) bracketed++;
      if (h.usAmPm) amPmCount++;
      current = { date: h.date, time: h.time, ampm: h.ampm, rest: h.rest, extra: [] };
      raw.push(current);
    } else if (current) {
      current.extra.push(line);
    } else if (line.trim()) {
      // Text before the first header: keep it as a system note.
      current = { date: null, time: null, ampm: null, rest: line, extra: [], orphan: true };
      raw.push(current);
    }
    if (i % step === 0) onProgress(0.5 * (i / lines.length));
  }

  const sample = [];
  for (let i = 0; i < raw.length && sample.length < 5000; i++) if (raw[i].date) sample.push(raw[i].date);
  const dateOrder = detectDateOrder(sample, amPmCount > raw.length / 2);
  const format = bracketed > raw.length / 2 ? 'ios' : 'android';

  // Pass 2: build messages.
  const senders = [];
  const senderIndex = new Map();
  const messages = [];
  const step2 = Math.max(1, Math.floor(raw.length / 50));

  for (let i = 0; i < raw.length; i++) {
    const r = raw[i];
    const ts = r.date ? toTimestamp(r.date, r.time, r.ampm, dateOrder) : (messages.length ? messages[messages.length - 1].ts : 0);

    // Strip trailing blank continuation lines.
    while (r.extra.length && !r.extra[r.extra.length - 1].trim()) r.extra.pop();

    let rest = r.rest;
    let sender = null;
    let body = rest;

    const sep = r.orphan ? -1 : rest.indexOf(': ');
    if (sep > 0) {
      const name = rest.slice(0, sep).replace(INVISIBLE, '').trim();
      if (!looksLikeSystemSender(name)) {
        sender = name;
        body = rest.slice(sep + 2);
      }
    } else if (!r.orphan && rest.endsWith(':') && r.extra.length) {
      // "Name:" followed by text on the next lines.
      const name = rest.slice(0, -1).replace(INVISIBLE, '').trim();
      if (!looksLikeSystemSender(name)) {
        sender = name;
        body = '';
      }
    }

    const hadMark = /^[‎‏]/.test(body);
    if (r.extra.length) body = body + (body ? '\n' : '') + r.extra.join('\n');
    body = body.replace(INVISIBLE, '');

    let msg;
    if (sender === null) {
      msg = { type: MSG.SYSTEM, text: body.trim() };
    } else {
      msg = classifyBody(body, hadMark);
      // iOS marks system notices like "Group: ‎Juan added María" with U+200E;
      // typed text never carries the mark.
      if (msg.type === MSG.TEXT && hadMark && format === 'ios' && !LOCATION.test(msg.text)) {
        msg = { type: MSG.SYSTEM, text: body.trim(), actor: sender };
        sender = null;
      }
    }

    if (msg.type === MSG.SYSTEM && E2E.test(msg.text)) msg.e2e = true;

    msg.id = messages.length;
    msg.ts = ts;
    if (sender !== null) {
      let idx = senderIndex.get(sender);
      if (idx === undefined) {
        idx = senders.length;
        senders.push(sender);
        senderIndex.set(sender, idx);
      }
      msg.s = idx;
    } else {
      msg.s = -1;
    }
    messages.push(msg);
    if (i % step2 === 0) onProgress(0.5 + 0.5 * (i / raw.length));
  }

  onProgress(1);
  return { messages, senders, dateOrder, format };
}

/** Guess a chat title from the exported file name. */
export function titleFromFileName(name) {
  if (!name) return '';
  const base = name.replace(/\.(txt|zip)$/i, '').trim();
  const m = /^(?:whatsapp chat (?:with|-)|chat de whatsapp con|conversa do whatsapp com|discussion whatsapp avec|whatsapp-chat mit|chat whatsapp con|whatsapp-chat met)\s+(.+)$/i.exec(base);
  if (m) return m[1].trim();
  if (/^_?chat$/i.test(base)) return '';
  return base;
}
