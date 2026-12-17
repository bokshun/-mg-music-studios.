// Vocal Room tools: pure maths for the spectrum analyzer, oscilloscope, noise generator and background loop.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

export const NOISE_KINDS = { white: 'White (hiss)', pink: 'Pink (soft rain)', brown: 'Brown (deep rumble)' };
export const LOOP_MAX_SECONDS = 600;
export const clampVolume = (v) => clamp(v, 0, 1);

// Noise samples, scaled so the loudest sample is 0.5. A seeded generator keeps tests repeatable.
export function noiseSamples(kind, length, rand = Math.random) {
  const out = new Float32Array(Math.max(1, Math.floor(length)));
  if (kind === 'pink') { // Paul Kellet's filter: -3 dB per octave
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < out.length; i++) {
      const w = rand() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    }
  } else if (kind === 'brown') { // leaky integrator: -6 dB per octave
    let last = 0;
    for (let i = 0; i < out.length; i++) { last = (last + 0.02 * (rand() * 2 - 1)) / 1.02; out[i] = last; }
  } else {
    for (let i = 0; i < out.length; i++) out[i] = rand() * 2 - 1;
  }
  let peak = 0; for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  const k = peak > 0 ? 0.5 / peak : 0;
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return out;
}

// Analyser dB values (one per frequency bin) to bar heights 0..1 on a log frequency scale, 50 Hz to 8 kHz.
export function spectrumBars(db, sampleRate, bars = 32, fMin = 50, fMax = 8000, floorDb = -100, ceilDb = -20) {
  const out = new Array(bars).fill(0);
  const binHz = sampleRate / 2 / db.length;
  for (let b = 0; b < bars; b++) {
    const lo = fMin * Math.pow(fMax / fMin, b / bars), hi = fMin * Math.pow(fMax / fMin, (b + 1) / bars);
    const i0 = Math.min(db.length - 1, Math.floor(lo / binHz)), i1 = Math.min(db.length - 1, Math.max(i0, Math.ceil(hi / binHz) - 1));
    let m = -Infinity; for (let i = i0; i <= i1; i++) if (db[i] > m) m = db[i];
    out[b] = clamp((m - floorDb) / (ceilDb - floorDb), 0, 1);
  }
  return out;
}

// Oscilloscope: start at a rising zero crossing so the wave holds still, then take n samples.
export function scopeWindow(samples, n) {
  const last = Math.max(0, samples.length - n);
  let start = 0;
  for (let i = 1; i < last; i++) { if (samples[i - 1] < 0 && samples[i] >= 0) { start = i; break; } }
  return samples.slice(start, start + n);
}
