import test from 'node:test';
import assert from 'node:assert/strict';
import {
  freqToMidi, midiToFreq, centsBetween, nearestScaleMidi, scalePitchClasses, normalizeTune,
  yinDetect, decimate, trackPitch, guessKey, buildShiftCurve, pitchAccuracy, noteName, TUNE_DEFAULTS,
} from '../src/lib/pitchMath.js';
import { psolaShift } from '../src/lib/pitchShift.js';
import { tuneSamples, analyzeTake } from '../src/lib/tuneTake.js';

const SR = 44100;

// A voice-like test signal: harmonics with falling strength, following a list of [midi, seconds] notes,
// with a phase-continuous oscillator so there are no clicks between notes.
function voice(notes, sr = SR, { gap = 0 } = {}) {
  const parts = []; let phase = 0;
  for (const [midi, secs] of notes) {
    const f = midiToFreq(midi); const n = Math.round(secs * sr);
    const seg = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      phase += (2 * Math.PI * f) / sr;
      let s = 0; for (let h = 1; h <= 8; h++) s += Math.sin(h * phase) / h;
      const fade = Math.min(1, i / 400, (n - i) / 400);
      seg[i] = 0.25 * s * fade;
    }
    parts.push(seg);
    if (gap) parts.push(new Float32Array(Math.round(gap * sr)));
  }
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float32Array(total); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const sine = (hz, secs, sr = SR) => Float32Array.from({ length: Math.round(secs * sr) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / sr));
// Deterministic noise so the test never flakes.
function noise(secs, sr = SR) { let s = 12345; return Float32Array.from({ length: Math.round(secs * sr) }, () => { s = (s * 1664525 + 1013904223) >>> 0; return ((s / 4294967296) * 2 - 1) * 0.3; }); }
const medianOf = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const medianVoicedHz = (track, from = 0, to = track.freq.length) => medianOf(Array.from(track.freq.slice(from, to)).filter((f) => f > 0));

test('note maths round-trips and names notes', () => {
  assert.equal(Math.round(freqToMidi(440)), 69);
  assert.ok(Math.abs(midiToFreq(60) - 261.6256) < 0.001);
  assert.ok(Math.abs(centsBetween(440 * Math.pow(2, 25 / 1200), 440) - 25) < 1e-6);
  assert.equal(noteName(60), 'C4'); assert.equal(noteName(69), 'A4'); assert.equal(noteName(61), 'C#4');
});

test('scale snapping respects the key and scale', () => {
  assert.equal(nearestScaleMidi(60.4, 'C', 'Major'), 60);
  assert.equal(nearestScaleMidi(61.7, 'C', 'Major'), 62);
  assert.equal(nearestScaleMidi(61.0, 'C', 'Major'), 60); // C# is not in C major; tie goes to the lower note
  assert.equal(nearestScaleMidi(63.2, 'C', 'Natural minor'), 63); // Eb is in C minor
  assert.equal(nearestScaleMidi(63.2, 'C', 'Major'), 64); // but not in C major
  assert.equal(nearestScaleMidi(61.2, 'C', 'Chromatic'), 61);
  assert.equal(nearestScaleMidi(66.0, 'G', 'Major'), 66); // F# is in G major
  assert.deepEqual([...scalePitchClasses('A', 'Minor pentatonic')].sort((a, b) => a - b), [0, 2, 4, 7, 9]);
});

test('normalizeTune rejects bad input', () => {
  assert.deepEqual(normalizeTune({}), TUNE_DEFAULTS);
  const n = normalizeTune({ key: 'H', scale: 'Dorian', strength: 9, retuneMs: -5 });
  assert.equal(n.key, 'C'); assert.equal(n.scale, 'Major'); assert.equal(n.strength, 1); assert.equal(n.retuneMs, 0);
  assert.equal(normalizeTune({ strength: NaN }).strength, 0);
});

test('YIN finds the pitch of pure tones at common sample rates, within 5 cents', () => {
  for (const sr of [44100, 48000]) {
    for (const hz of [110, 196, 261.63, 440, 660]) {
      const t = trackPitch(sine(hz, 0.6, sr), sr);
      const f = medianVoicedHz(t);
      assert.ok(Math.abs(centsBetween(f, hz)) < 5, `${hz} Hz at ${sr}: got ${f}`);
    }
  }
});

test('YIN finds the pitch of a harmonic voice-like tone and does not jump an octave', () => {
  const x = voice([[55, 0.8]]); // G3 = 196 Hz
  const t = trackPitch(x, SR);
  const voiced = Array.from(t.freq).filter((f) => f > 0);
  assert.ok(voiced.length > t.freq.length * 0.8);
  for (const f of voiced.slice(3, -3)) assert.ok(Math.abs(centsBetween(f, midiToFreq(55))) < 8, `frame at ${f}`);
});

test('silence and noise are reported as unvoiced', () => {
  const s = trackPitch(new Float32Array(SR / 2), SR);
  assert.ok(Array.from(s.freq).every((f) => f === 0));
  const n = trackPitch(noise(0.5), SR);
  const voiced = Array.from(n.freq).filter((f) => f > 0).length;
  assert.ok(voiced < n.freq.length * 0.1, `noise voiced in ${voiced}/${n.freq.length} frames`);
});

test('yinDetect refuses windows that run off the end of the data', () => {
  assert.equal(yinDetect(new Float32Array(100), 0, 50, 12000), null);
  assert.equal(decimate(new Float32Array(10), 4).length, 2);
});

test('guessKey finds C major from a C major melody', () => {
  const melody = [60, 62, 64, 65, 67, 69, 71, 72, 67, 64, 60].map((m) => [m, 0.3]);
  const g = guessKey(trackPitch(voice(melody), SR));
  assert.equal(g.key, 'C'); assert.equal(g.scale, 'Major');
  assert.equal(guessKey(trackPitch(new Float32Array(SR / 2), SR)), null);
});

test('correction curve: strength, speed and unvoiced fade-out', () => {
  const frames = 200; const hop = 512;
  const make = (hz) => ({ hop, sampleRate: SR, freq: new Float32Array(frames).fill(hz), confidence: new Float32Array(frames).fill(1) });
  const flat = make(midiToFreq(60 - 0.3)); // C4, 30 cents flat
  const full = buildShiftCurve(flat, { key: 'C', scale: 'Major', strength: 1, retuneMs: 0 });
  assert.ok(Math.abs(full.cents[50] - 30) < 0.5, `full: ${full.cents[50]}`);
  const half = buildShiftCurve(flat, { key: 'C', scale: 'Major', strength: 0.5, retuneMs: 0 });
  assert.ok(Math.abs(half.cents[50] - 15) < 0.5);
  const none = buildShiftCurve(flat, { key: 'C', scale: 'Major', strength: 0, retuneMs: 0 });
  assert.ok(Array.from(none.cents).every((c) => c === 0));
  const slow = buildShiftCurve(flat, { key: 'C', scale: 'Major', strength: 1, retuneMs: 200 });
  assert.ok(slow.cents[2] < 10 && slow.cents[199] > 29, 'slow retune glides in, then arrives');
  assert.ok(slow.cents[10] > slow.cents[2], 'monotonic glide');
  const gap = make(midiToFreq(59.7)); gap.freq.fill(0, 100);
  const faded = buildShiftCurve(gap, { key: 'C', scale: 'Major', strength: 1, retuneMs: 0 });
  assert.ok(Math.abs(faded.cents[99]) > 29 && Math.abs(faded.cents[199]) < 0.5, 'correction fades out over silence');
  const wild = buildShiftCurve(make(midiToFreq(61.5)), { key: 'C', scale: 'Major', strength: 1, retuneMs: 0 });
  assert.ok(Array.from(wild.cents).every((c) => Math.abs(c) <= 350));
});

test('a note between two scale notes does not flicker (hysteresis)', () => {
  const frames = 120; const hop = 512;
  // Wobbles around the midpoint between C4 and D4 (61.0), which is not in C major.
  const freq = Float32Array.from({ length: frames }, (_, i) => midiToFreq(61 + (i % 2 ? 0.05 : -0.05)));
  const t = { hop, sampleRate: SR, freq, confidence: new Float32Array(frames).fill(1) };
  const { targetMidi } = buildShiftCurve(t, { key: 'C', scale: 'Major', strength: 1, retuneMs: 0 });
  assert.equal(new Set(Array.from(targetMidi)).size, 1);
});

test('PSOLA shifts a voice by the requested amount and keeps its length and level', () => {
  const x = voice([[57, 1.2]]); // A3 = 220 Hz
  const track = trackPitch(x, SR);
  for (const cents of [-100, -30, 30, 100]) {
    const shift = new Float32Array(track.freq.length).fill(cents);
    const y = psolaShift(x, SR, track, shift);
    assert.equal(y.length, x.length);
    assert.ok(Array.from(y).every(Number.isFinite));
    const t2 = trackPitch(y, SR);
    const got = centsBetween(medianVoicedHz(t2, 10, t2.freq.length - 10), 220);
    assert.ok(Math.abs(got - cents) < 6, `asked ${cents}, got ${got.toFixed(1)}`);
    const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    const ratio = rms(y.slice(8000, -8000)) / rms(x.slice(8000, -8000));
    assert.ok(ratio > 0.8 && ratio < 1.25, `level ratio ${ratio.toFixed(2)} at ${cents} cents`);
  }
});

test('PSOLA with zero shift leaves the voice essentially unchanged', () => {
  const x = voice([[57, 1.0]]);
  const track = trackPitch(x, SR);
  const y = psolaShift(x, SR, track, new Float32Array(track.freq.length));
  let num = 0, dx = 0, dy = 0;
  for (let i = 6000; i < x.length - 6000; i++) { num += x[i] * y[i]; dx += x[i] * x[i]; dy += y[i] * y[i]; }
  assert.ok(num / Math.sqrt(dx * dy) > 0.98, `correlation ${num / Math.sqrt(dx * dy)}`);
});

test('PSOLA handles tracks with no voiced frames without damage', () => {
  const x = noise(0.5);
  const y = psolaShift(x, SR, trackPitch(x, SR), new Float32Array(100));
  assert.equal(y.length, x.length);
  assert.ok(Array.from(y).every(Number.isFinite));
});

test('tuning an out-of-tune melody moves it onto the scale; strength scales the effect', () => {
  // C major melody, every note off by a different amount (+45, -35, +30, -40, +25 cents).
  const offs = [0.45, -0.35, 0.3, -0.4, 0.25]; const notes = [60, 64, 67, 62, 65];
  const x = voice(notes.map((m, i) => [m + offs[i], 0.7]), SR, { gap: 0.1 });
  const analysis = analyzeTake(x, SR);
  const hard = tuneSamples(x, SR, { key: 'C', scale: 'Major', strength: 1, retuneMs: 0 }, analysis);
  assert.ok(hard.before.meanCentsOff > 25, `before ${hard.before.meanCentsOff}`);
  assert.ok(hard.after.meanCentsOff < 10, `after ${hard.after.meanCentsOff}`);
  assert.equal(hard.samples.length, x.length);
  const soft = tuneSamples(x, SR, { key: 'C', scale: 'Major', strength: 0.5, retuneMs: 0 }, analysis);
  assert.ok(soft.after.meanCentsOff > hard.after.meanCentsOff + 5 && soft.after.meanCentsOff < soft.before.meanCentsOff - 5,
    `soft ${soft.after.meanCentsOff}, hard ${hard.after.meanCentsOff}, before ${soft.before.meanCentsOff}`);
  const off = tuneSamples(x, SR, { key: 'C', scale: 'Major', strength: 0, retuneMs: 0 }, analysis);
  assert.ok(Math.abs(off.after.meanCentsOff - off.before.meanCentsOff) < 3);
});
