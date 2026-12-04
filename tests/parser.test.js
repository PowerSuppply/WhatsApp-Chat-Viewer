import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseChat, detectDateOrder, titleFromFileName, MSG } from '../js/parser.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const d = (...a) => new Date(...a).getTime();

test('iOS English export', () => {
  const { messages, senders, format, dateOrder } = parseChat(fixture('ios-en.txt'));
  assert.equal(format, 'ios');
  assert.equal(dateOrder, 'MDY');
  assert.deepEqual(senders, ['Alice', 'Bob']);

  const [e2e, hny, multi, img, audio, del, edited, att, sys, poll] = messages;
  assert.equal(e2e.type, MSG.SYSTEM);
  assert.ok(e2e.e2e);
  assert.equal(hny.text, 'Happy new year! 🎉');
  assert.equal(hny.ts, d(2024, 11, 31, 22, 31, 2));
  assert.equal(multi.text, 'Thanks!\nThis is a second line\nand a third one');
  assert.equal(img.type, MSG.OMITTED);
  assert.equal(img.media, 'image');
  assert.equal(audio.media, 'audio');
  assert.equal(del.type, MSG.DELETED);
  assert.equal(edited.text, 'I meant this');
  assert.ok(edited.edited);
  assert.equal(att.type, MSG.MEDIA);
  assert.equal(att.file, '00000012-PHOTO-2025-01-01-00-00-00.jpg');
  assert.equal(att.media, 'image');
  assert.equal(att.ts, d(2025, 0, 1, 0, 0, 0));
  assert.equal(sys.type, MSG.SYSTEM);
  assert.equal(sys.s, -1);
  assert.equal(poll.type, MSG.POLL);
  assert.equal(poll.text, 'Where do we eat?');
  assert.deepEqual(poll.options, [{ text: 'Pizza', votes: 2 }, { text: 'Sushi', votes: 1 }]);
  assert.equal(messages.length, 10);
});

test('Android Spanish export', () => {
  const { messages, senders, format, dateOrder } = parseChat(fixture('android-es.txt'));
  assert.equal(format, 'android');
  assert.equal(dateOrder, 'DMY');
  assert.deepEqual(senders, ['Juan', 'María', 'Pedro']);
  const t = messages.map((m) => m.type);
  assert.deepEqual(t, [
    MSG.SYSTEM, MSG.SYSTEM, MSG.TEXT, MSG.OMITTED, MSG.MEDIA, MSG.DELETED, MSG.TEXT, MSG.TEXT, MSG.SYSTEM, MSG.OMITTED,
  ]);
  assert.ok(messages[0].e2e);
  assert.equal(messages[1].text, 'Juan creó el grupo "Familia: 2025"');
  assert.equal(messages[4].file, 'IMG-20241231-WA0001.jpg');
  assert.equal(messages[4].text, 'Mira esta foto');
  // A message containing a date must not be split into a new message.
  assert.equal(messages[6].text, 'Nos vemos el 12/05/2024 10:00 en casa');
  assert.equal(messages[7].text, 'hola: qué tal');
  assert.equal(messages[9].media, 'image');
  assert.equal(messages[7].ts, d(2025, 0, 13, 8, 0));
});

test('Android 12h English', () => {
  const { messages, dateOrder } = parseChat(fixture('android-en-12h.txt'));
  assert.equal(dateOrder, 'MDY');
  assert.equal(messages[0].ts, d(2024, 0, 2, 21, 5));
  assert.equal(messages[2].ts, d(2024, 0, 3, 0, 15));
});

test('Spanish "p. m." markers', () => {
  const { messages } = parseChat(fixture('android-es-ampm.txt'));
  assert.equal(messages[0].ts, d(2024, 0, 5, 22, 30));
  assert.equal(messages[1].ts, d(2024, 0, 6, 1, 0));
});

test('German dotted dates', () => {
  const { messages, dateOrder } = parseChat(fixture('dotted-de.txt'));
  assert.equal(dateOrder, 'DMY');
  assert.equal(messages[1].type, MSG.OMITTED);
  assert.equal(messages[1].media, 'image');
});

test('ISO dates', () => {
  const { messages, dateOrder } = parseChat(fixture('iso.txt'));
  assert.equal(dateOrder, 'YMD');
  assert.equal(messages[0].ts, d(2024, 2, 5, 14, 22, 1));
});

test('CRLF line endings', () => {
  const { messages } = parseChat(fixture('android-en-12h.txt').replace(/\n/g, '\r\n'));
  assert.equal(messages.length, 3);
  assert.equal(messages[0].text, 'Hi');
});

test('date order heuristics', () => {
  assert.equal(detectDateOrder(['13/01/24']), 'DMY');
  assert.equal(detectDateOrder(['01/13/24']), 'MDY');
  assert.equal(detectDateOrder(['2024-01-01']), 'YMD');
  // Ambiguous: chronological order decides (DMY goes 1 Feb -> 1 Mar)
  assert.equal(detectDateOrder(['01/02/24', '01/03/24', '02/03/24']), 'DMY');
});

test('progress callback reaches 1', () => {
  let last = 0;
  parseChat(fixture('android-es.txt'), { onProgress: (p) => (last = p) });
  assert.equal(last, 1);
});

test('title from file name', () => {
  assert.equal(titleFromFileName('WhatsApp Chat with Mom.txt'), 'Mom');
  assert.equal(titleFromFileName('Chat de WhatsApp con Familia.zip'), 'Familia');
  assert.equal(titleFromFileName('_chat.txt'), '');
});
