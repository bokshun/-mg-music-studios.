import test from 'node:test';
import assert from 'node:assert/strict';
import { beatTimes, countInSeconds, liveNote, loopForLine, loopJump, scaleSequence, tuneStatus } from '../src/lib/practiceMath.js';
import { detectFrameHz, makeSmoother } from '../src/lib/livePitch.js';
import { midiToFreq } from '../src/lib/pitchMath.js';

const tone = (hz, sr, n, amp = 0.4) => Float32Array.from({ length: n }, (_, i) => amp * (Math.sin(2 * Math.PI * hz * i / sr) + 0.4 * Math.sin(4 * Math.PI * hz * i / sr)));

test('liveNote: on a scale note is ~0 cents; 30 cents sharp reads +30', () => {
  const on = liveNote(midiToFreq(69), { key: 'A', scale: 'Major' });
  assert.equal(on.name, 'A4'); assert.equal(on.target, 69); assert.equal(on.cents, 0);
  const sharp = liveNote(midiToFreq(69.3), { key: 'A', scale: 'Major' });
  assert.equal(sharp.cents, 30);
  assert.equal(liveNote(0), null);
});

test('liveNote snaps to the key, and a warm-up target overrides the key', () => {
  const r = liveNote(midiToFreq(61.1), { key: 'C', scale: 'Major' }); // C#4 is not in C major: nearest is C4 or D4
  assert.ok([60, 62].includes(r.target));
  const w = liveNote(midiToFreq(61.1), { key: 'C', scale: 'Major', targetMidi: 61 });
  assert.equal(w.target, 61); assert.equal(w.cents, 10); assert.equal(w.fromWarmup, true);
});

test('tuneStatus bands', () => {
  assert.equal(tuneStatus(-10), 'good'); assert.equal(tuneStatus(30), 'close'); assert.equal(tuneStatus(-60), 'off');
});

test('scaleSequence: C major one octave up and back; starts at the first matching root', () => {
  assert.deepEqual(scaleSequence('C', 'Major', 60, 1), [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]);
  assert.equal(scaleSequence('D', 'Major', 60, 1)[0], 62);
  assert.equal(scaleSequence('A', 'Minor pentatonic', 57, 2).length, 2 * (5 * 2 + 1) - 1);
  assert.deepEqual(scaleSequence('C', 'Nope', 60, 1), []);
});

test('beatTimes and count-in length', () => {
  assert.deepEqual(beatTimes(120, 4, 1), [1, 1.5, 2, 2.5]);
  assert.equal(countInSeconds(120, 4), 2);
  assert.equal(countInSeconds(10, 4), 8); // bpm clamped to 30
});

test('loopJump only jumps with a valid loop, at or past the end', () => {
  assert.equal(loopJump(5, 2, 8), null);
  assert.equal(loopJump(8.01, 2, 8), 2);
  assert.equal(loopJump(9, null, 8), null);
  assert.equal(loopJump(9, 2, 2.2), null); // loop too short
});

test('loopForLine adds a lead-in and a tail; untimed lines give null', () => {
  assert.deepEqual(loopForLine({ text: 'x', start: 10, end: 14 }), { a: 9.6, b: 14.3 });
  assert.deepEqual(loopForLine({ text: 'x', start: 0.1, end: 2 }).a, 0);
  assert.equal(loopForLine({ text: 'x' }), null);
});

test('live detector finds 220, 330 and 440 Hz within 10 cents at 44.1 and 48 kHz; silence and noise give 0', () => {
  for (const sr of [44100, 48000]) for (const hz of [220, 330, 440]) {
    const got = detectFrameHz(tone(hz, sr, 2048), sr);
    assert.ok(got > 0 && Math.abs(1200 * Math.log2(got / hz)) < 10, `${hz}@${sr} -> ${got}`);
  }
  assert.equal(detectFrameHz(new Float32Array(2048), 48000), 0);
  assert.equal(detectFrameHz(Float32Array.from({ length: 2048 }, () => (Math.random() - 0.5) * 0.4), 48000), 0);
});

test('smoother ignores a single glitch and goes quiet when the voice stops', () => {
  const sm = makeSmoother(5);
  [440, 440, 440, 441].forEach((h) => sm(h));
  assert.ok(Math.abs(sm(900) - 440) < 2);
  [0, 0, 0, 0].forEach((h) => sm(h));
  assert.equal(sm(0), 0);
});
