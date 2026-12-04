import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readZip, findChatEntry, isZip, mimeFor } from '../js/zip.js';

const bytes = readFileSync(new URL('./fixtures/export.zip', import.meta.url));
const blob = new Blob([bytes]);

test('reads entries and finds the chat', async () => {
  assert.ok(isZip(new Uint8Array(bytes.subarray(0, 4))));
  const entries = await readZip(blob);
  assert.deepEqual([...entries.keys()].sort(), ['00000012-PHOTO-2025-01-01-00-00-00.jpg', '_chat.txt', 'carpeta/ñandú.txt']);
  const chat = findChatEntry(entries);
  assert.equal(chat.name, '_chat.txt');
  const text = await chat.text();
  assert.equal(text, readFileSync(new URL('./fixtures/ios-en.txt', import.meta.url), 'utf8'));
});

test('stored and deflated entries', async () => {
  const entries = await readZip(blob);
  const img = entries.get('00000012-PHOTO-2025-01-01-00-00-00.jpg');
  const b = await img.getBlob(mimeFor(img.name));
  assert.equal(b.type, 'image/jpeg');
  assert.equal(b.size, 120);
  assert.equal(await entries.get('carpeta/ñandú.txt').text(), 'hola'.repeat(100));
  assert.equal(entries.get('carpeta/ñandú.txt').baseName, 'ñandú.txt');
});

test('rejects non-zip data', async () => {
  await assert.rejects(readZip(new Blob(['not a zip at all'])));
});
