import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWordsLength, toMono16k, dropRunaways, chunksToLines, mergeWords } from '../src/lib/wordsText.js';

test('length check rejects empty and very long songs', () => {
  assert.equal(checkWordsLength(0).ok, false);
  assert.equal(checkWordsLength(200).ok, true);
  assert.equal(checkWordsLength(9 * 60).ok, false);
});

test('toMono16k averages channels and resamples', () => {
  const a = new Float32Array(44100).fill(1);
  const b = new Float32Array(44100).fill(0);
  const out = toMono16k([a, b], 44100);
  assert.equal(out.length, 16000);
  assert.ok(Math.abs(out[100] - 0.5) < 1e-6);
  assert.equal(toMono16k([a], 16000).length, 44100);
});

test('runaway repeated lines are cut after four copies', () => {
  const lines = Array(10).fill('la la la').concat(['the end']);
  assert.equal(dropRunaways(lines).length, 5);
  assert.deepEqual(dropRunaways(['a', 'b', 'a', 'b']), ['a', 'b', 'a', 'b']);
});

test('chunks become lines at pauses and long runs', () => {
  const chunks = [
    { text: ' hello', timestamp: [0, 0.5] }, { text: ' island', timestamp: [0.5, 1] },
    { text: ' night', timestamp: [3, 3.5] },
  ];
  assert.deepEqual(chunksToLines(chunks), ['hello island', 'night']);
  assert.deepEqual(chunksToLines([{ text: '' }, { text: '  ' }]), []);
});

test('mergeWords replaces or adds below', () => {
  assert.equal(mergeWords('old', 'new', 'replace'), 'new');
  assert.equal(mergeWords('old', 'new', 'append'), 'old\n\nnew');
  assert.equal(mergeWords('', 'new', 'append'), 'new');
  assert.equal(mergeWords('keep', '', 'replace'), 'keep');
});
