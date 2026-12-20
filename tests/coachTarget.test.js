import test from 'node:test';
import assert from 'node:assert/strict';
import { midiToFreq } from '../src/lib/pitchMath.js';
import { buildTarget, targetQuality, checkTargetLength, TARGET_MAX_MINUTES } from '../src/lib/coachTarget.js';

const SR = 16000;
// A pretend singer: a steady voice-like tone (a few harmonics) per piece [start, end, midi].
function voice(pieces, seconds) {
  const x = new Float32Array(Math.floor(seconds * SR));
  for (const [s, e, midi] of pieces) {
    const f = midiToFreq(midi);
    for (let i = Math.floor(s * SR); i < Math.min(x.length, Math.floor(e * SR)); i++) {
      const t = i / SR; x[i] = 0.4 * Math.sin(2 * Math.PI * f * t) + 0.15 * Math.sin(2 * Math.PI * 2 * f * t) + 0.07 * Math.sin(2 * Math.PI * 3 * f * t);
    }
  }
  return x;
}

test('a pretend melody becomes the right notes, range and breath mark', () => {
  const t = buildTarget(voice([[0.5, 1.5, 60], [1.7, 2.7, 64], [3.5, 4.5, 67], [4.7, 5.7, 62]], 6.5), SR);
  assert.deepEqual(t.notes.map((n) => Math.round(n.midi)), [60, 64, 67, 62]);
  assert.ok(t.notes.every((n, i) => i === 0 || n.start > t.notes[i - 1].end));
  assert.ok(Math.abs(t.notes[0].start - 0.5) < 0.1);
  assert.equal(t.breaths.length, 1);
  assert.equal(t.range.low, 'C4'); assert.equal(t.range.high, 'G4');
  assert.equal(t.quality.level, 'good');
  assert.ok(Math.abs(t.duration - 6.5) < 0.01);
});

test('silence and tiny clips are reported, not crashed on', () => {
  assert.equal(buildTarget(new Float32Array(SR * 3), SR).quality.level, 'none');
  assert.equal(buildTarget(new Float32Array(SR * 3), SR).range, null);
  assert.equal(buildTarget(voice([[0.2, 0.9, 60]], 1.5), SR).quality.level, 'few');
  assert.equal(buildTarget(new Float32Array(10), SR).notes.length, 0);
});

test('quality wording and length check', () => {
  assert.equal(targetQuality([], 0).level, 'none');
  const busy = Array.from({ length: 80 }, (_, i) => ({ start: i * 0.15, end: i * 0.15 + 0.12, midi: 60 }));
  assert.equal(targetQuality(busy, 9.6).level, 'busy');
  assert.equal(checkTargetLength(0).length > 0, true);
  assert.equal(checkTargetLength(100), '');
  assert.equal(checkTargetLength(TARGET_MAX_MINUTES * 60 + 1).length > 0, true);
});
