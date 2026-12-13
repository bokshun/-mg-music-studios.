import test from 'node:test';
import assert from 'node:assert/strict';
import { activeLine, clearTimes, fillEnds, lineFill, linesToLrc, parseLyrics, spreadEvenly, stampLine, wordSpans } from '../src/lib/singAlong.js';

test('plain text becomes untimed lines, blanks dropped', () => {
  const r = parseLyrics('Move your body\n\n  Shake   that booty  \n');
  assert.equal(r.format, 'text');
  assert.equal(r.timed, false);
  assert.deepEqual(r.lines.map((l) => l.text), ['Move your body', 'Shake that booty']);
});

test('LRC: stamps, several stamps per line, sorted, ends filled from the next line', () => {
  const r = parseLyrics('[ti:Song]\n[00:12.50]Second\n[00:05.00]First\n[00:30.0][00:40.25]Chorus');
  assert.equal(r.format, 'lrc');
  assert.equal(r.timed, true);
  assert.deepEqual(r.lines.map((l) => [l.text, l.start]), [['First', 5], ['Second', 12.5], ['Chorus', 30], ['Chorus', 40.25]]);
  assert.equal(r.lines[0].end, 12.5 > 5 + 8 ? 13 : 12.5); // next line starts before the 8 s cap, so it ends there
  assert.equal(r.lines[3].end, 44.25); // last line lasts 4 s
});

test('generator lyrics.json (starts[] and end) and line-only json both load as timed', () => {
  const r = parseLyrics(JSON.stringify([{ text: 'A b', starts: [1, 1.5], end: 2.5 }, { text: 'C d', start: 3, end: 4 }]));
  assert.equal(r.format, 'json');
  assert.equal(r.timed, true);
  assert.deepEqual(r.lines.map((l) => [l.start, l.end]), [[1, 2.5], [3, 4]]);
});

test('json with some untimed lines is not "timed"; bad json falls back to text', () => {
  assert.equal(parseLyrics('[{"text":"a","start":1},{"text":"b"}]').timed, false);
  assert.equal(parseLyrics('[not json').format, 'text');
  assert.equal(parseLyrics('').format, 'empty');
});

test('activeLine finds the line being sung, a little early, and -1 before the first', () => {
  const lines = fillEnds([{ text: 'a', start: 10 }, { text: 'b', start: 20 }, { text: 'c', start: 30 }]);
  assert.equal(activeLine(lines, 0), -1);
  assert.equal(activeLine(lines, 9.9), 0); // lead of 0.15 s
  assert.equal(activeLine(lines, 25), 1);
  assert.equal(activeLine(lines, 999), 2);
  assert.equal(activeLine([{ text: 'x' }], 5), -1); // untimed
});

test('lineFill rises from 0 to 1 across the line and never goes backwards', () => {
  const line = { text: 'hello big world', start: 10, end: 14 };
  assert.equal(lineFill(line, 9), 0);
  let prev = 0;
  for (let t = 10; t <= 14.2; t += 0.05) { const f = lineFill(line, t); assert.ok(f >= prev - 1e-9, `t=${t}`); prev = f; }
  assert.equal(lineFill(line, 20), 1);
  assert.ok(lineFill(line, 12) > 0.2 && lineFill(line, 12) < 1);
});

test('wordSpans cover the text and respect the word cap except for the last word', () => {
  const spans = wordSpans({ text: 'one two three', start: 0, end: 12 });
  assert.equal(spans.length, 3);
  assert.ok(spans[0].t1 - spans[0].t0 <= 0.55 + 1e-9);
  assert.equal(spans[2].t1, 12);
  assert.equal(spans[2].c1, 1);
});

test('stampLine clears later stamps and recomputes ends; round trip through LRC', () => {
  let lines = [{ text: 'a' }, { text: 'b' }, { text: 'c' }];
  lines = stampLine(lines, 0, 1.234);
  lines = stampLine(lines, 1, 5);
  lines = stampLine(lines, 2, 9);
  assert.deepEqual(lines.map((l) => l.start), [1.234, 5, 9]);
  assert.equal(lines[0].end, 5);
  lines = stampLine(lines, 1, 6); // re-tap line 1: line 2 is cleared
  assert.equal(lines[2].start, undefined);
  const back = parseLyrics(linesToLrc(stampLine(stampLine(clearTimes(lines), 0, 1.234), 1, 5)));
  assert.deepEqual(back.lines.map((l) => [l.text, l.start]), [['a', 1.23], ['b', 5]]);
});

test('spreadEvenly covers the whole song, in order, weighted by line length', () => {
  const out = spreadEvenly([{ text: 'short' }, { text: 'a much much longer line of words' }], 100);
  assert.equal(out[0].start, 0);
  assert.ok(Math.abs(out[1].end - 100) < 1e-9);
  assert.equal(out[0].end, out[1].start);
  assert.ok(out[1].end - out[1].start > out[0].end - out[0].start);
  assert.deepEqual(spreadEvenly([{ text: 'x' }], 0), [{ text: 'x' }]);
});
