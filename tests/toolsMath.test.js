import test from 'node:test';
import assert from 'node:assert/strict';
import { noiseSamples, spectrumBars, scopeWindow, clampVolume, NOISE_KINDS } from '../src/lib/toolsMath.js';

const seeded = () => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const energyRatio = (x) => { // energy in rapid changes vs slow ones: higher means brighter noise
  let d = 0, e = 0; for (let i = 1; i < x.length; i++) { d += (x[i] - x[i - 1]) ** 2; e += x[i] ** 2; } return d / e;
};

test('noise: right length, peak 0.5, no NaN, and brighter-to-darker order white > pink > brown', () => {
  const r = {};
  for (const k of Object.keys(NOISE_KINDS)) {
    const x = noiseSamples(k, 40000, seeded());
    assert.equal(x.length, 40000);
    assert.ok(Math.abs(Math.max(...x.map(Math.abs)) - 0.5) < 1e-6, k);
    assert.ok(x.every(Number.isFinite));
    r[k] = energyRatio(x);
  }
  assert.ok(r.white > r.pink && r.pink > r.brown, JSON.stringify(r));
  assert.equal(noiseSamples('white', 0).length, 1);
});

test('spectrum bars: a tone lights its own bar, silence is flat, values stay 0..1', () => {
  const sr = 48000, bins = 1024; const db = new Float32Array(bins).fill(-140);
  db[Math.round(1000 / (sr / 2 / bins))] = -30;
  const bars = spectrumBars(db, sr, 32);
  const top = bars.indexOf(Math.max(...bars));
  const centre = 50 * Math.pow(160, (top + 0.5) / 32);
  assert.ok(centre > 700 && centre < 1400, `centre ${centre}`);
  assert.ok(bars.every((v) => v >= 0 && v <= 1));
  assert.ok(spectrumBars(new Float32Array(bins).fill(-Infinity), sr).every((v) => v === 0));
  assert.equal(spectrumBars(db, sr, 8).length, 8);
});

test('scope window starts at a rising zero crossing and is n long', () => {
  const x = new Float32Array(4000); for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * i / 100 + 1);
  const w = scopeWindow(x, 500);
  assert.equal(w.length, 500); assert.ok(Math.abs(w[0]) < 0.07);
  assert.equal(scopeWindow(new Float32Array(10), 500).length, 10);
});

test('volume is clamped', () => { assert.equal(clampVolume(2), 1); assert.equal(clampVolume(-1), 0); assert.equal(clampVolume(NaN), 0); assert.equal(clampVolume(0.4), 0.4); });
