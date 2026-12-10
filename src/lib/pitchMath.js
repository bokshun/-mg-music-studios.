// Pitch detection, key/scale snapping and the correction curve for the Vocal Practice Room.
// Pure JavaScript with no browser APIs and no dependencies, so everything here is unit-testable in Node
// and there is nothing extra to license. Detection is the YIN method (de Cheveigne and Kawahara, 2002),
// re-implemented here from the published paper.

export const A4_HZ = 440;

export const freqToMidi = (hz) => 69 + 12 * Math.log2(hz / A4_HZ);
export const midiToFreq = (midi) => A4_HZ * Math.pow(2, (midi - 69) / 12);
export const centsBetween = (hzA, hzB) => 1200 * Math.log2(hzA / hzB);

export const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Semitone offsets from the key's root note.
export const SCALES = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  'Natural minor': [0, 2, 3, 5, 7, 8, 10],
  'Major pentatonic': [0, 2, 4, 7, 9],
  'Minor pentatonic': [0, 3, 5, 7, 10],
  Blues: [0, 3, 5, 6, 7, 10],
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const TUNE_RANGES = {
  strength: { min: 0, max: 1, step: 0.05, label: 'Strength', unit: '' },
  retuneMs: { min: 0, max: 400, step: 10, label: 'Retune speed (0 = instant, robotic)', unit: 'ms' },
};
export const TUNE_DEFAULTS = { key: 'C', scale: 'Major', strength: 0.8, retuneMs: 80 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

export function normalizeTune(input = {}) {
  const key = KEYS.includes(input.key) ? input.key : TUNE_DEFAULTS.key;
  const scale = Object.prototype.hasOwnProperty.call(SCALES, input.scale) ? input.scale : TUNE_DEFAULTS.scale;
  const pick = (name) => clamp(input[name] === undefined ? TUNE_DEFAULTS[name] : Number(input[name]), TUNE_RANGES[name].min, TUNE_RANGES[name].max);
  return { key, scale, strength: pick('strength'), retuneMs: pick('retuneMs') };
}

// The set of pitch classes (0..11, C = 0) allowed by a key and scale.
export function scalePitchClasses(key, scale) {
  const root = KEYS.indexOf(key);
  return new Set(SCALES[scale].map((i) => (root + i) % 12));
}

// Nearest allowed note (as a MIDI number) to a fractional MIDI pitch. Ties go to the lower note.
export function nearestScaleMidi(midi, key, scale) {
  const allowed = scalePitchClasses(key, scale);
  const base = Math.round(midi);
  let best = null;
  for (let m = base - 7; m <= base + 7; m++) {
    if (!allowed.has(((m % 12) + 12) % 12)) continue;
    const d = Math.abs(m - midi);
    if (best === null || d < best.d - 1e-9) best = { m, d };
  }
  return best.m;
}

export function noteName(midi) {
  const m = Math.round(midi);
  return `${KEYS[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

// ---- YIN pitch detection ----------------------------------------------------------------------

// Average groups of `factor` samples. Pitch detection does not need the top of the spectrum, and
// working at a quarter of the sample rate makes analysis about 16 times cheaper.
export function decimate(samples, factor) {
  const n = Math.floor(samples.length / factor);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < factor; j++) s += samples[i * factor + j];
    out[i] = s / factor;
  }
  return out;
}

// Detect the pitch of one window of `x` starting at `start`. Returns { freq, confidence } or null if unvoiced.
export function yinDetect(x, start, windowLen, sampleRate, { minHz = 70, maxHz = 900, threshold = 0.15, silenceRms = 0.004 } = {}) {
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  const tauMax = Math.min(Math.floor(sampleRate / minHz), windowLen);
  if (start < 0 || start + windowLen + tauMax >= x.length) return null;

  let energy = 0;
  for (let j = 0; j < windowLen; j++) energy += x[start + j] * x[start + j];
  if (Math.sqrt(energy / windowLen) < silenceRms) return null;

  // Difference function, then the cumulative mean normalised difference.
  const cmnd = new Float32Array(tauMax + 2);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let d = 0;
    for (let j = 0; j < windowLen; j++) { const diff = x[start + j] - x[start + j + tau]; d += diff * diff; }
    running += d;
    cmnd[tau] = running > 0 ? (d * tau) / running : 1;
  }

  // First dip under the threshold, followed down to its local minimum.
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
      tau = t; break;
    }
  }
  if (tau < 0) return null; // no clear periodicity: breath, consonant or noise

  // Parabolic interpolation around the minimum for sub-sample accuracy.
  let refined = tau;
  if (tau > 1 && tau < tauMax) {
    const a = cmnd[tau - 1], b = cmnd[tau], c = cmnd[tau + 1];
    const denom = a - 2 * b + c;
    if (Math.abs(denom) > 1e-12) refined = tau + (0.5 * (a - c)) / denom;
  }
  return { freq: sampleRate / refined, confidence: clamp(1 - cmnd[tau], 0, 1) };
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Track the pitch of a whole recording. Returns one value per `hop` samples (of the original rate);
// frame i is centred on sample i * hop. freq[i] is 0 where the sound is unvoiced or silent.
export function trackPitch(samples, sampleRate, { hop = 512, minHz = 70, maxHz = 900, decimation } = {}) {
  const dec = decimation ?? Math.max(1, Math.round(sampleRate / 12000));
  const x = dec > 1 ? decimate(samples, dec) : samples;
  const sr = sampleRate / dec;
  const windowLen = Math.round(sr * 0.032); // about 32 ms, enough for two periods of the lowest voices
  const frames = Math.floor(samples.length / hop) + 1;
  const freq = new Float32Array(frames);
  const confidence = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const centre = (i * hop) / dec;
    const r = yinDetect(x, Math.round(centre - windowLen / 2), windowLen, sr, { minHz, maxHz });
    if (r) { freq[i] = r.freq; confidence[i] = r.confidence; }
  }
  // Remove single-frame glitches (an octave jump for one frame) with a 5-point median on voiced runs.
  const cleaned = Float32Array.from(freq);
  for (let i = 2; i < frames - 2; i++) {
    if (freq[i] === 0) continue;
    const neighbours = [freq[i - 2], freq[i - 1], freq[i], freq[i + 1], freq[i + 2]].filter((f) => f > 0);
    if (neighbours.length >= 4) cleaned[i] = median(neighbours);
  }
  return { hop, sampleRate, freq: cleaned, confidence };
}

// Best-guess key and scale (Major or Natural minor) from a pitch track. A guess only: the user can override it.
export function guessKey(track) {
  const hist = new Array(12).fill(0);
  for (let i = 0; i < track.freq.length; i++) {
    if (track.freq[i] <= 0) continue;
    const pc = ((Math.round(freqToMidi(track.freq[i])) % 12) + 12) % 12;
    hist[pc] += Math.max(0.2, track.confidence[i]);
  }
  const total = hist.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  let best = null;
  for (let k = 0; k < 12; k++) {
    for (const scale of ['Major', 'Natural minor']) {
      const allowed = scalePitchClasses(KEYS[k], scale);
      let score = 0;
      for (const pc of allowed) score += hist[pc];
      score += 0.35 * hist[k] + 0.15 * hist[(k + 7) % 12]; // singers lean on the tonic and the fifth
      if (!best || score > best.score) best = { key: KEYS[k], scale, score };
    }
  }
  return { key: best.key, scale: best.scale, coverage: best.score / total };
}

// ---- Correction curve -------------------------------------------------------------------------

// For every frame of a pitch track, how many cents to move the voice so it lands on the key/scale.
//   strength  0..1: how much of the error is corrected (1 = all of it).
//   retuneMs: how quickly the correction follows. 0 = jumps instantly (robotic); larger = glides (natural).
// Returns { cents: Float32Array, targetMidi: Float32Array } with one entry per frame.
export function buildShiftCurve(track, settings, { maxShiftCents = 350 } = {}) {
  const { key, scale, strength, retuneMs } = normalizeTune(settings);
  const n = track.freq.length;
  const dt = track.hop / track.sampleRate;
  const alpha = retuneMs <= 0 ? 1 : 1 - Math.exp(-dt / (retuneMs / 1000));
  const releaseAlpha = 1 - Math.exp(-dt / 0.06); // fade the correction out over unvoiced stretches
  const cents = new Float32Array(n);
  const targetMidi = new Float32Array(n);
  let current = 0;
  let heldTarget = null;
  let gap = 0;
  for (let i = 0; i < n; i++) {
    const f = track.freq[i];
    if (f > 0) {
      const midi = freqToMidi(f);
      let target = nearestScaleMidi(midi, key, scale);
      // Hysteresis: stay on the current note until the voice is clearly closer to another one,
      // so a note sitting between two scale notes does not flicker back and forth.
      if (heldTarget !== null && gap * dt < 0.12 && target !== heldTarget && Math.abs(midi - heldTarget) < Math.abs(midi - target) + 0.15) target = heldTarget;
      heldTarget = target; gap = 0;
      const desired = clamp((target - midi) * 100 * strength, -maxShiftCents, maxShiftCents);
      current += alpha * (desired - current);
      targetMidi[i] = target;
    } else {
      gap++;
      current += releaseAlpha * (0 - current);
    }
    cents[i] = current;
  }
  return { cents, targetMidi };
}

// How far the voiced frames of a track sit from the nearest note of the key/scale, in cents.
export function pitchAccuracy(track, key, scale) {
  let sum = 0; let count = 0;
  for (let i = 0; i < track.freq.length; i++) {
    const f = track.freq[i];
    if (f <= 0) continue;
    const midi = freqToMidi(f);
    sum += Math.abs(midi - nearestScaleMidi(midi, key, scale)) * 100;
    count++;
  }
  return { meanCentsOff: count ? sum / count : null, voicedFrames: count };
}
