// Saved chats in IndexedDB, optionally encrypted with a password (AES-GCM + PBKDF2).
// The original export file is stored so it can be reopened exactly as it was.

const DB = 'wcv';
const STORE = 'chats';
const PBKDF2_ITERATIONS = 310000;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(mode, fn) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const store = db.transaction(STORE, mode).objectStore(STORE);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function fingerprint(blob) {
  // Cheap identity: size + hash of the first and last 64 KB.
  const head = await blob.slice(0, 65536).arrayBuffer();
  const tail = await blob.slice(Math.max(0, blob.size - 65536)).arrayBuffer();
  const buf = new Uint8Array(head.byteLength + tail.byteLength + 8);
  buf.set(new Uint8Array(head), 0);
  buf.set(new Uint8Array(tail), head.byteLength);
  new DataView(buf.buffer).setFloat64(buf.length - 8, blob.size);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function listChats() {
  const all = await tx('readonly', (s) => s.getAll());
  return all
    .map(({ data, ...meta }) => meta)
    .sort((a, b) => b.savedAt - a.savedAt);
}

/**
 * @param {Blob} file   original export (.txt or .zip)
 * @param {object} meta {title, fileName, count, me}
 * @param {string} [password]
 */
export async function saveChat(file, meta, password) {
  const id = await fingerprint(file);
  const rec = { id, ...meta, size: file.size, savedAt: Date.now(), encrypted: false, type: file.type || '' };
  if (password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    rec.data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await file.arrayBuffer());
    Object.assign(rec, { encrypted: true, salt, iv });
  } else {
    rec.data = file;
  }
  await tx('readwrite', (s) => s.put(rec));
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  return id;
}

export async function hasChat(id) {
  return !!(await tx('readonly', (s) => s.getKey(id)));
}

/** @returns {Promise<{file: File, meta: object}>} throws 'WRONG_PASSWORD' */
export async function loadChat(id, password) {
  const rec = await tx('readonly', (s) => s.get(id));
  if (!rec) throw new Error('NOT_FOUND');
  let data = rec.data;
  if (rec.encrypted) {
    try {
      const key = await deriveKey(password || '', rec.salt);
      data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, key, data);
    } catch {
      throw new Error('WRONG_PASSWORD');
    }
  }
  const { data: _omit, ...meta } = rec;
  return { file: new File([data], rec.fileName || 'chat', { type: rec.type }), meta };
}

export async function updateMeta(id, patch) {
  const rec = await tx('readonly', (s) => s.get(id));
  if (!rec) return;
  await tx('readwrite', (s) => s.put({ ...rec, ...patch }));
}

export function deleteChat(id) {
  return tx('readwrite', (s) => s.delete(id));
}
