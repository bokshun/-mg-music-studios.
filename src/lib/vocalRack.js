// The Vocal Room "More effects" rack: pure rules (ranges, presets, safe settings, audio parameters).
// Every effect is OFF until the person switches it on, so the Vocal Room sounds exactly as before until then.
// No browser APIs here, so all of it can be tested in Node.

const num = (v, lo, hi, def) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : def));

// param: [min, max, step, default, label, unit]
const P = (min, max, step, def, label, unit = '') => ({ min, max, step, def, label, unit });

export const RACK_EFFECTS = {
  gate: {
    label: 'Noise gate', hint: 'Quiets the mic between words so room noise and breaths drop away.',
    params: { thresholdDb: P(-70, -20, 1, -50, 'Threshold', 'dB'), holdMs: P(20, 500, 10, 120, 'Hold open', 'ms') },
    presets: { Light: { thresholdDb: -58, holdMs: 200 }, Medium: { thresholdDb: -48, holdMs: 140 }, Tight: { thresholdDb: -38, holdMs: 80 } },
  },
  distortion: {
    label: 'Distortion', hint: 'Warm crunch to full fuzz.',
    params: { drivePct: P(0, 100, 1, 30, 'Drive', '%'), mixPct: P(0, 100, 1, 60, 'Mix', '%') },
    presets: { 'Warm crunch': { drivePct: 25, mixPct: 50 }, Grit: { drivePct: 55, mixPct: 60 }, Fuzz: { drivePct: 90, mixPct: 80 } },
  },
  chorus: {
    label: 'Chorus', hint: 'Doubles the voice with a slightly moving copy for a wider, fuller sound.',
    params: {
      gainPct: P(0, 100, 1, 60, 'Gain', '%'), delayMs: P(5, 100, 1, 40, 'Delay time', 'ms'),
      rateHz: P(0.1, 5, 0.05, 0.5, 'Modulation frequency', 'Hz'), depthPct: P(0, 50, 1, 5, 'Modulation depth', '%'),
    },
    presets: {
      Light: { gainPct: 40, delayMs: 25, rateHz: 0.4, depthPct: 4 }, Strong: { gainPct: 80, delayMs: 40, rateHz: 0.5, depthPct: 5 },
      Wide: { gainPct: 70, delayMs: 60, rateHz: 0.3, depthPct: 12 }, Shimmer: { gainPct: 60, delayMs: 30, rateHz: 1.5, depthPct: 8 },
    },
  },
  flanger: {
    label: 'Flanger', hint: 'A sweeping, jet-plane whoosh.',
    params: {
      delayMs: P(0.5, 10, 0.1, 3, 'Delay time', 'ms'), feedbackPct: P(0, 90, 1, 50, 'Feedback', '%'),
      rateHz: P(0.05, 3, 0.05, 0.3, 'Sweep speed', 'Hz'), depthMs: P(0, 5, 0.1, 2, 'Sweep depth', 'ms'),
    },
    presets: {
      Subtle: { delayMs: 2, feedbackPct: 25, rateHz: 0.2, depthMs: 1 }, Classic: { delayMs: 3, feedbackPct: 50, rateHz: 0.3, depthMs: 2 },
      Jet: { delayMs: 5, feedbackPct: 80, rateHz: 0.15, depthMs: 4 },
    },
  },
  vibrato: {
    label: 'Vibrato', hint: 'The pitch wavers gently, like a singer holding a note.',
    params: { rateHz: P(0.5, 10, 0.1, 5, 'Speed', 'Hz'), depthPct: P(0, 100, 1, 30, 'Depth', '%') },
    presets: { Gentle: { rateHz: 4.5, depthPct: 20 }, Classic: { rateHz: 5.5, depthPct: 40 }, Wobble: { rateHz: 3, depthPct: 80 } },
  },
  tremolo: {
    label: 'Tremolo', hint: 'The volume pulses up and down.',
    params: { rateHz: P(0.5, 20, 0.1, 5, 'Speed', 'Hz'), depthPct: P(0, 100, 1, 50, 'Depth', '%') },
    presets: { 'Slow pulse': { rateHz: 2, depthPct: 40 }, Classic: { rateHz: 6, depthPct: 50 }, Helicopter: { rateHz: 14, depthPct: 90 } },
  },
  longEcho: {
    label: 'Long echo', hint: 'Echoes that can stretch to 3 seconds. (The Echo above stops at 0.8 seconds.)',
    params: { timeMs: P(100, 3000, 10, 600, 'Time', 'ms'), feedbackPct: P(0, 80, 1, 40, 'Repeats', '%'), mixPct: P(0, 80, 1, 35, 'Mix', '%') },
    presets: { 'Dub echo': { timeMs: 600, feedbackPct: 50, mixPct: 35 }, Slapback: { timeMs: 120, feedbackPct: 10, mixPct: 30 }, Canyon: { timeMs: 2634, feedbackPct: 35, mixPct: 30 } },
  },
};

// The order the effects are heard in (left to right).
export const RACK_ORDER = ['gate', 'distortion', 'chorus', 'flanger', 'vibrato', 'tremolo', 'longEcho'];

export function defaultEffect(name) {
  const e = RACK_EFFECTS[name];
  const out = { on: false };
  for (const [k, p] of Object.entries(e.params)) out[k] = p.def;
  return out;
}

export function defaultRack() {
  return Object.fromEntries(RACK_ORDER.map((n) => [n, defaultEffect(n)]));
}

// Fill anything missing and clamp every value into its range, so bad input can never reach the audio graph.
export function normalizeRack(input = {}) {
  const out = {};
  for (const name of RACK_ORDER) {
    const src = input?.[name] || {};
    const e = { on: src.on === true };
    for (const [k, p] of Object.entries(RACK_EFFECTS[name].params)) e[k] = num(src[k], p.min, p.max, p.def);
    out[name] = e;
  }
  return out;
}

export function applyPreset(rack, name, presetName) {
  const preset = RACK_EFFECTS[name]?.presets?.[presetName];
  if (!preset) return normalizeRack(rack);
  return normalizeRack({ ...rack, [name]: { ...rack[name], ...preset } });
}

// Reset one effect to its starting values. It keeps its on/off switch where it was.
export function resetEffect(rack, name) {
  return normalizeRack({ ...rack, [name]: { ...defaultEffect(name), on: Boolean(rack?.[name]?.on) } });
}

export function presetNameOf(effect, name) {
  const presets = RACK_EFFECTS[name].presets;
  return Object.keys(presets).find((p) => Object.entries(presets[p]).every(([k, v]) => effect?.[k] === v)) || '';
}

export function anyOn(rack) {
  return RACK_ORDER.some((n) => rack?.[n]?.on === true);
}

// Audio-graph numbers for one effect, in seconds / ratios, so the chain code has no maths of its own.
export function stageParams(name, e) {
  switch (name) {
    case 'chorus': {
      const base = e.delayMs / 1000;
      return { wet: e.gainPct / 100, baseDelay: base, lfoHz: e.rateHz, lfoDepth: base * (e.depthPct / 100) };
    }
    case 'flanger': {
      const base = e.delayMs / 1000;
      return { baseDelay: base, feedback: Math.min(0.7, e.feedbackPct / 100), lfoHz: e.rateHz, lfoDepth: Math.min(base * 0.9, e.depthMs / 1000) };
    }
    case 'vibrato': {
      const base = 0.006; // 6 ms centre delay; the swing is a fraction of it
      return { baseDelay: base, lfoHz: e.rateHz, lfoDepth: base * 0.9 * (e.depthPct / 100) };
    }
    case 'tremolo': {
      const d = e.depthPct / 100;
      return { base: 1 - d / 2, lfoHz: e.rateHz, lfoDepth: d / 2 }; // gain swings between 1 - d and 1
    }
    case 'distortion': return { k: 1 + (e.drivePct / 100) * 40, wet: e.mixPct / 100 };
    case 'longEcho': return { time: e.timeMs / 1000, feedback: e.feedbackPct / 100, mix: e.mixPct / 100 };
    case 'gate': return { thresholdDb: e.thresholdDb, holdSec: e.holdMs / 1000 };
    default: return {};
  }
}

// A smooth "soft clip" curve for the distortion. Louder input is pushed further into the curve.
export function distortionCurve(k, size = 1025) {
  const c = new Float32Array(size);
  const norm = Math.tanh(k) || 1;
  for (let i = 0; i < size; i++) c[i] = Math.tanh(k * ((i / (size - 1)) * 2 - 1)) / norm;
  return c;
}

// The gate decision: open when louder than the threshold, stay open for the hold time after it drops below.
export function gateStep({ levelDb, thresholdDb, holdSec, sinceLoudSec, dtSec }) {
  if (levelDb >= thresholdDb) return { open: true, sinceLoudSec: 0 };
  const since = sinceLoudSec + dtSec;
  return { open: since < holdSec, sinceLoudSec: since };
}
