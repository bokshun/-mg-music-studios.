import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toStereo, planSegments, checkLength, sumStems, limitStem, formatDuration, speedNote, stemNames,
  MODEL_SEGMENT, MAX_MINUTES,
} from '../src/lib/stemSplit.js';
import { DemucsProcessor } from 'demucs-web';

test('toStereo copies a mono file to both sides', () => {
  const m = new Float32Array([1, 2, 3]);
  const [l, r] = toStereo([m]);
  assert.equal(l, m); assert.equal(r, m);
  assert.throws(() => toStereo([]));
});

test('planSegments matches the processor stride', () => {
  assert.equal(planSegments(0), 0);
  assert.equal(planSegments(1000), 1);
  assert.equal(planSegments(MODEL_SEGMENT), 1);
  const stride = Math.floor(MODEL_SEGMENT * 0.75);
  assert.equal(planSegments(MODEL_SEGMENT + stride), 2);
  assert.equal(planSegments(MODEL_SEGMENT + stride + 1), 3);
});

test('checkLength allows normal songs and refuses very long or empty ones', () => {
  assert.equal(checkLength(188).ok, true);
  assert.equal(checkLength(MAX_MINUTES * 60).ok, true);
  const long = checkLength(MAX_MINUTES * 60 + 1);
  assert.equal(long.ok, false); assert.match(long.message, /6 minutes/);
  assert.equal(checkLength(0).ok, false);
});

test('sumStems adds stems and lowers the level only when it would clip', () => {
  const a = { left: new Float32Array([0.2, 0.4]), right: new Float32Array([0.1, 0.1]) };
  const b = { left: new Float32Array([0.3, 0.3]), right: new Float32Array([0.1, 0.2]) };
  const s = sumStems([a, b]);
  assert.equal(s.scaled, false);
  assert.ok(Math.abs(s.left[0] - 0.5) < 1e-6 && Math.abs(s.right[1] - 0.3) < 1e-6);
  const loud = sumStems([{ left: new Float32Array([0.9]), right: new Float32Array([0.9]) }, { left: new Float32Array([0.9]), right: new Float32Array([0.2]) }]);
  assert.equal(loud.scaled, true);
  assert.ok(Math.max(...loud.left, ...loud.right) <= 0.99 + 1e-6);
  assert.throws(() => sumStems([a, { left: new Float32Array(1), right: new Float32Array(1) }]));
});

test('limitStem leaves safe audio alone and scales overshoot', () => {
  const ok = { left: new Float32Array([0.5]), right: new Float32Array([-0.5]) };
  assert.equal(limitStem(ok).scaled, false);
  const hot = limitStem({ left: new Float32Array([2]), right: new Float32Array([-1]) });
  assert.equal(hot.scaled, true);
  assert.ok(Math.abs(hot.left[0]) <= 0.99 + 1e-6);
});

test('formatDuration, speedNote and stemNames', () => {
  assert.equal(formatDuration(188), '3:08');
  assert.match(speedNote(true, 188), /graphics chip/);
  assert.match(speedNote(false, 188), /slower route/);
  assert.deepEqual(stemNames('Move Your Body.mp3'), { vocals: 'Move Your Body - Vocals', instrumental: 'Move Your Body - Instrumental' });
});

// The real AI model is not downloaded in tests. This stub returns correctly shaped outputs so we can check
// the chunking, the progress calls and that a throw from the progress callback stops the work (Cancel).
function stubOrt() {
  class Tensor { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; } }
  const session = {
    inputNames: ['mix', 'spec'],
    outputNames: ['time'],
    async run() {
      const samples = MODEL_SEGMENT;
      const data = new Float32Array(4 * 2 * samples);
      for (let t = 0; t < 4; t++) data.fill((t + 1) / 10, t * 2 * samples, (t + 1) * 2 * samples);
      return { time: new Tensor('float32', data, [1, 4, 2, samples]) };
    },
  };
  return { ort: { Tensor }, session };
}

test('the processor splits a long input into the planned number of passes', async () => {
  const { ort, session } = stubOrt();
  const seen = [];
  const p = new DemucsProcessor({ ort, onProgress: (i) => seen.push(i.totalSegments) });
  p.session = session;
  const n = MODEL_SEGMENT * 2;
  const out = await p.separate(new Float32Array(n), new Float32Array(n));
  assert.equal(seen.length, planSegments(n));
  assert.equal(out.vocals.left.length, n);
  assert.ok(Math.abs(out.vocals.left[10] - 0.4) < 1e-5);
});

test('throwing from the progress callback stops the split (Cancel)', async () => {
  const { ort, session } = stubOrt();
  let calls = 0;
  const p = new DemucsProcessor({ ort, onProgress: () => { calls++; throw new Error('cancelled'); } });
  p.session = session;
  const n = MODEL_SEGMENT * 3;
  await assert.rejects(() => p.separate(new Float32Array(n), new Float32Array(n)), /cancelled/);
  assert.equal(calls, 1);
});
