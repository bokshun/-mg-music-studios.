// Pure rules for EQ, compressor and mastering presets (no sound here, so it can all be tested).
// Used by the loop grid (live and when saving a WAV) and by the "Master a song" tool.

export const MASTER_LIMITS = { eqDb: { min: -12, max: 12 }, comp: { min: 0, max: 1 } };

// A preset is three tone controls (bass, middle, treble, in dB) and how much compression (0 to 1).
export const MASTER_PRESETS = {
  Off: { lowDb: 0, midDb: 0, highDb: 0, comp: 0 },
  Clean: { lowDb: 0, midDb: 0, highDb: 1, comp: 0.25 },
  Warm: { lowDb: 3, midDb: -1, highDb: -2, comp: 0.4 },
  Bright: { lowDb: -1, midDb: 0, highDb: 4, comp: 0.3 },
  Loud: { lowDb: 2, midDb: 0, highDb: 2, comp: 0.8 },
  Radio: { lowDb: 1, midDb: 2, highDb: 3, comp: 0.6 },
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : 0));

export function normalizeMaster(input = {}) {
  const { eqDb, comp } = MASTER_LIMITS;
  return {
    lowDb: clamp(input.lowDb, eqDb.min, eqDb.max),
    midDb: clamp(input.midDb, eqDb.min, eqDb.max),
    highDb: clamp(input.highDb, eqDb.min, eqDb.max),
    comp: clamp(input.comp, comp.min, comp.max),
  };
}

// Compressor settings for an amount from 0 (off) to 1 (heavy), plus a make-up gain so it does not just get quieter.
export function compParams(amount) {
  const a = clamp(amount, 0, 1);
  if (a === 0) return { threshold: 0, ratio: 1, knee: 0, attack: 0.01, release: 0.2, makeupDb: 0 };
  return { threshold: -8 - a * 22, ratio: 1.5 + a * 6.5, knee: 12, attack: 0.012, release: 0.22, makeupDb: a * 6 };
}

export function presetNameFor(settings) {
  const s = normalizeMaster(settings);
  return Object.keys(MASTER_PRESETS).find((n) => {
    const p = MASTER_PRESETS[n];
    return p.lowDb === s.lowDb && p.midDb === s.midDb && p.highDb === s.highDb && p.comp === s.comp;
  }) || 'Custom';
}

// Gain that brings the loudest sample to `targetDb` below full scale (default -1 dB). Quiet files get louder, never clipped.
export function peakGain(peak, targetDb = -1) {
  if (!(peak > 0)) return 1;
  return Math.pow(10, targetDb / 20) / peak;
}

export function rmsDb(channels) {
  let sum = 0; let n = 0;
  for (const ch of channels) { for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i]; n += ch.length; }
  return n && sum > 0 ? 10 * Math.log10(sum / n) : -Infinity;
}

export function peakOf(channels) {
  let p = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > p) p = v; }
  return p;
}

export const MASTER_MAX_MINUTES = 10;
export function checkMasterLength(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'That file has no sound in it.';
  if (seconds > MASTER_MAX_MINUTES * 60) return `That song is longer than ${MASTER_MAX_MINUTES} minutes. Try a shorter file.`;
  return '';
}

// "My song - mastered" -> "My song-mastered.wav" (letters, digits, spaces and . _ - only)
export function masterFileName(name) {
  return `${String(name || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/ - /g, '-') || 'song-mastered'}.wav`;
}
