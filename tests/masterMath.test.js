import test from 'node:test';
import assert from 'node:assert/strict';
import { MASTER_PRESETS, normalizeMaster, compParams, presetNameFor, peakGain, rmsDb, peakOf, checkMasterLength } from '../src/lib/masterMath.js';

test('master settings are kept inside safe limits', () => {
  const s = normalizeMaster({ lowDb: 50, midDb: -50, highDb: 'x', comp: 4 });
  assert.deepEqual(s, { lowDb: 12, midDb: -12, highDb: 0, comp: 1 });
  assert.deepEqual(normalizeMaster(), MASTER_PRESETS.Off);
});

test('compressor amount 0 is off, and more amount means lower threshold, higher ratio and more make-up gain', () => {
  const off = compParams(0); assert.equal(off.ratio, 1); assert.equal(off.makeupDb, 0);
  const a = compParams(0.3); const b = compParams(0.9);
  assert.ok(b.threshold < a.threshold); assert.ok(b.ratio > a.ratio); assert.ok(b.makeupDb > a.makeupDb);
});

test('every preset is valid and is recognised by name; changed values are Custom', () => {
  for (const [name, p] of Object.entries(MASTER_PRESETS)) { assert.deepEqual(normalizeMaster(p), p, name); assert.equal(presetNameFor(p), name); }
  assert.equal(presetNameFor({ ...MASTER_PRESETS.Warm, lowDb: 4 }), 'Custom');
});

test('peak gain brings the loudest sample to -1 dB and handles silence', () => {
  const g = peakGain(0.25); assert.ok(Math.abs(0.25 * g - Math.pow(10, -1 / 20)) < 1e-9);
  assert.equal(peakGain(0), 1);
  assert.ok(Math.abs(peakOf([new Float32Array([0.1, -0.7, 0.3])]) - 0.7) < 1e-6);
  assert.ok(rmsDb([new Float32Array([0.5, 0.5])]) > rmsDb([new Float32Array([0.1, 0.1])]));
  assert.equal(rmsDb([new Float32Array(4)]), -Infinity);
});

test('songs that are empty or too long are refused', () => {
  assert.match(checkMasterLength(0), /no sound/);
  assert.match(checkMasterLength(601), /longer than/);
  assert.equal(checkMasterLength(180), '');
});

import { masterFileName } from '../src/lib/masterMath.js';
test('mastered files get a safe name', () => {
  assert.equal(masterFileName("Chris' song - mastered"), 'Chris song-mastered.wav');
  assert.equal(masterFileName(''), 'song-mastered.wav');
});
