import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, findMatches, normalize, emojiOnlyCount, extractUrls, makeAnonymizer, maskPhones } from '../js/format.js';

test('bold, italic, strike', () => {
  assert.deepEqual(tokenize('hola *mundo*'), [
    { t: 'text', v: 'hola ' },
    { t: 'b', c: [{ t: 'text', v: 'mundo' }] },
  ]);
  assert.deepEqual(tokenize('_a_ ~b~'), [
    { t: 'i', c: [{ t: 'text', v: 'a' }] },
    { t: 'text', v: ' ' },
    { t: 's', c: [{ t: 'text', v: 'b' }] },
  ]);
});

test('nested styles', () => {
  assert.deepEqual(tokenize('*_x_*'), [{ t: 'b', c: [{ t: 'i', c: [{ t: 'text', v: 'x' }] }] }]);
});

test('markers inside words are not styles', () => {
  assert.deepEqual(tokenize('2*3*4 snake_case_name'), [{ t: 'text', v: '2*3*4 snake_case_name' }]);
  assert.deepEqual(tokenize('* no *'), [{ t: 'text', v: '* no *' }]);
});

test('code and urls', () => {
  assert.deepEqual(tokenize('```*no* bold```'), [{ t: 'code', v: '*no* bold' }]);
  assert.deepEqual(tokenize('see https://example.com/a_b_c.'), [
    { t: 'text', v: 'see ' },
    { t: 'url', v: 'https://example.com/a_b_c' },
    { t: 'text', v: '.' },
  ]);
  assert.deepEqual(extractUrls('a www.x.com b http://y.org/z'), ['www.x.com', 'http://y.org/z']);
});

test('accent-insensitive matches map back to original text', () => {
  const text = 'Mañana ÉXITO éxito';
  const r = findMatches(text, normalize('exito'));
  assert.deepEqual(r.map(([a, b]) => text.slice(a, b)), ['ÉXITO', 'éxito']);
  assert.deepEqual(findMatches('😀 hola', 'hola'), [[3, 7]]);
});

test('emoji-only detection', () => {
  assert.equal(emojiOnlyCount('😂😂'), 2);
  assert.equal(emojiOnlyCount('👍🏽'), 1);
  assert.equal(emojiOnlyCount('ok 😂'), 0);
});

test('anonymizer', () => {
  const anon = makeAnonymizer(['María López', 'Juan'], (i) => `Persona ${i + 1}`);
  assert.equal(anon('Hola María López, soy Juan: +34 600 11 22 33'), 'Hola Persona 1, soy Persona 2: •••• ••••');
  assert.equal(maskPhones('a las 10:30'), 'a las 10:30');
});
