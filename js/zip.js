// Minimal ZIP reader for WhatsApp "export with media" archives.
//
// It reads only the central directory up front and slices each file out of the
// original Blob on demand, so a multi-GB export never has to sit in memory.
// "Stored" entries are returned as zero-copy Blob slices; "deflated" ones are
// inflated with the browser's native DecompressionStream (no dependencies).
// ZIP64 archives (> 4 GB or > 65535 entries) are supported.

const SIG_EOCD = 0x06054b50;
const SIG_EOCD64 = 0x06064b50;
const SIG_EOCD64_LOC = 0x07064b50;
const SIG_CEN = 0x02014b50;
const SIG_LOC = 0x04034b50;

async function readBytes(blob, start, end) {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

function u64(dv, off) {
  return dv.getUint32(off, true) + dv.getUint32(off + 4, true) * 2 ** 32;
}

const utf8 = new TextDecoder('utf-8');
let cp437 = null;
function decodeName(bytes, isUtf8) {
  if (isUtf8) return utf8.decode(bytes);
  // Most tools write UTF-8 even without the flag; fall back to cp437 only on invalid UTF-8.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      cp437 = cp437 || new TextDecoder('ibm437');
      return cp437.decode(bytes);
    } catch {
      return utf8.decode(bytes);
    }
  }
}

export function isZip(bytes) {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5) ;
}

/**
 * @param {Blob} blob
 * @returns {Promise<Map<string, ZipEntry>>} entries keyed by full path
 */
export async function readZip(blob) {
  const size = blob.size;
  const tailLen = Math.min(size, 65557 + 22);
  const tail = await readBytes(blob, size - tailLen, size);
  const tdv = new DataView(tail.buffer);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tdv.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP: end of central directory not found');

  let count = tdv.getUint16(eocd + 10, true);
  let cdSize = tdv.getUint32(eocd + 12, true);
  let cdOffset = tdv.getUint32(eocd + 16, true);

  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc >= 0 && tdv.getUint32(loc, true) === SIG_EOCD64_LOC) {
      const eocd64Off = u64(tdv, loc + 8);
      const e64 = await readBytes(blob, eocd64Off, eocd64Off + 56);
      const dv = new DataView(e64.buffer);
      if (dv.getUint32(0, true) !== SIG_EOCD64) throw new Error('ZIP64: bad record');
      count = u64(dv, 32);
      cdSize = u64(dv, 40);
      cdOffset = u64(dv, 48);
    }
  }

  const cd = await readBytes(blob, cdOffset, cdOffset + cdSize);
  const dv = new DataView(cd.buffer);
  const entries = new Map();
  let p = 0;
  for (let n = 0; n < count && p + 46 <= cd.length; n++) {
    if (dv.getUint32(p, true) !== SIG_CEN) throw new Error('ZIP: bad central directory');
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    let compSize = dv.getUint32(p + 20, true);
    let uncompSize = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    let localOffset = dv.getUint32(p + 42, true);
    const name = decodeName(cd.subarray(p + 46, p + 46 + nameLen), (flags & 0x800) !== 0);

    // ZIP64 extra field
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = dv.getUint16(e, true);
      const len = dv.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (uncompSize === 0xffffffff) { uncompSize = u64(dv, q); q += 8; }
        if (compSize === 0xffffffff) { compSize = u64(dv, q); q += 8; }
        if (localOffset === 0xffffffff) { localOffset = u64(dv, q); q += 8; }
      }
      e += 4 + len;
    }

    if (!name.endsWith('/')) {
      entries.set(name, new ZipEntry(blob, name, method, compSize, uncompSize, localOffset, (flags & 1) !== 0));
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export class ZipEntry {
  constructor(blob, name, method, compSize, size, localOffset, encrypted) {
    Object.assign(this, { blob, name, method, compSize, size, localOffset, encrypted });
    this.baseName = name.split('/').pop();
    this._cache = null;
  }

  /** @returns {Promise<Blob>} */
  async getBlob(type = '') {
    if (this._cache) return this._cache;
    if (this.encrypted) throw new Error('ZIP: encrypted entries are not supported');
    const head = await readBytes(this.blob, this.localOffset, this.localOffset + 30);
    const hdv = new DataView(head.buffer);
    if (hdv.getUint32(0, true) !== SIG_LOC) throw new Error('ZIP: bad local header');
    const start = this.localOffset + 30 + hdv.getUint16(26, true) + hdv.getUint16(28, true);
    const raw = this.blob.slice(start, start + this.compSize);
    let out;
    if (this.method === 0) {
      out = raw.slice(0, raw.size, type);
    } else if (this.method === 8) {
      const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out = await new Response(stream).blob();
      if (type) out = out.slice(0, out.size, type);
    } else {
      throw new Error(`ZIP: compression method ${this.method} not supported`);
    }
    this._cache = out;
    return out;
  }

  async text() {
    return (await this.getBlob()).text();
  }
}

const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic',
  mp4: 'video/mp4', '3gp': 'video/3gpp', mov: 'video/quicktime', webm: 'video/webm',
  opus: 'audio/ogg', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav', amr: 'audio/amr',
  pdf: 'application/pdf', vcf: 'text/vcard', txt: 'text/plain',
};
export function mimeFor(name) {
  return MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream';
}

/** Pick the chat transcript inside an export. */
export function findChatEntry(entries) {
  let best = null;
  for (const e of entries.values()) {
    if (!/\.txt$/i.test(e.name)) continue;
    if (/(^|\/)_chat\.txt$/i.test(e.name)) return e;
    if (!best || e.size > best.size) best = e;
  }
  return best;
}
