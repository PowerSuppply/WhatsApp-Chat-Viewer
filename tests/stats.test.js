import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChat } from '../js/parser.js';
import { computeStats } from '../js/stats.js';

const chat = [
  '01/03/24, 10:00 - Ana: hola 😀 pizza',
  '01/03/24, 10:05 - Beto: hola! pizza pizza 😀😀',
  '02/03/24, 09:00 - Ana: <Multimedia omitido>',
  '02/03/24, 09:01 - Beto: https://example.com mira',
  '04/03/24, 23:00 - Ana: Se eliminó este mensaje',
  '04/03/24, 23:00 - Juan añadió a Beto',
].join('\n');

test('basic stats', () => {
  const { messages, senders } = parseChat(chat);
  const s = computeStats(messages, senders);
  assert.equal(s.total, 5);
  const [ana, beto] = s.senders;
  assert.equal(ana.messages, 3);
  assert.equal(beto.messages, 2);
  assert.equal(ana.media, 1);
  assert.equal(ana.deleted, 1);
  assert.equal(beto.links, 1);
  assert.equal(beto.emojis, 2);
  assert.equal(ana.starts, 3);       // 10:00, next day 09:00, 04/03 23:00
  assert.equal(beto.medianReply, 3 * 60000); // median of 5 min and 1 min
  assert.deepEqual(s.topEmojis[0], ['😀', 3]);
  assert.deepEqual(s.topWords[0], ['pizza', 3]);
  assert.equal(s.activeDays, 3);
  assert.equal(s.streak.length, 2);
  assert.equal(s.busiest.count, 2);
  assert.deepEqual(s.timeline, [{ month: '2024-03', count: 5 }]);
  assert.equal(s.byWeekday.reduce((a, b) => a + b), 5);
  assert.equal(s.spanDays, 4);
});
