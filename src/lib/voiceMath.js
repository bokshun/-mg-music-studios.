// Voice Changer: pure rules (effects, ranges, presets, the built-in voices, custom voices).
// No browser APIs here, so it can all be tested in Node. The sound itself is made in voiceChain.js.

const num = (v, lo, hi, def) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : def));
const P = (min, max, step, def, label, unit = '') => ({ min, max, step, def, label, unit });

export const MAX_BLOCKS = 12;
export const PITCH_WINDOW = 0.1; // seconds: length of the two overlapping grains the pitch shifter uses

// The effects a voice can be built from. "Add effect" in the editor lists these.
export const BLOCK_TYPES = {
  amplify: {
    label: 'Amplify', params: { gainPct: P(0, 400, 1, 100, 'Gain', '%') },
    presets: { 'Quarter volume': { gainPct: 25 }, Quieter: { gainPct: 50 }, Louder: { gainPct: 150 }, 'Much louder': { gainPct: 250 } },
  },
  eq3: {
    label: '3 Band Equalizer',
    params: { lowDb: P(-24, 24, 1, 0, 'Gain (100 Hz)', 'dB'), midDb: P(-24, 24, 1, 0, 'Gain (900 Hz)', 'dB'), highDb: P(-24, 24, 1, 0, 'Gain (2500 Hz)', 'dB') },
    presets: { 'Bass boost': { lowDb: 8, midDb: 0, highDb: 0 }, 'Far away': { lowDb: 2, midDb: -6, highDb: -12 }, Bright: { lowDb: -2, midDb: 0, highDb: 8 }, Warm: { lowDb: 4, midDb: 0, highDb: -3 } },
  },
  reverb: {
    label: 'Reverb', params: { seconds: P(0.3, 6, 0.1, 1.5, 'Size', 's'), mixPct: P(0, 100, 1, 30, 'Mix', '%') },
    presets: { Bathroom: { seconds: 0.6, mixPct: 35 }, Hall: { seconds: 2.6, mixPct: 55 }, Cathedral: { seconds: 4.5, mixPct: 60 } },
  },
  echo: {
    label: 'Echo', params: { timeMs: P(20, 2000, 10, 300, 'Time', 'ms'), feedbackPct: P(0, 80, 1, 35, 'Repeats', '%'), mixPct: P(0, 100, 1, 35, 'Mix', '%') },
    presets: { Slapback: { timeMs: 120, feedbackPct: 10, mixPct: 30 }, Cave: { timeMs: 240, feedbackPct: 35, mixPct: 25 }, Canyon: { timeMs: 1100, feedbackPct: 45, mixPct: 40 } },
  },
  pitch: {
    label: 'Pitch', params: { semitones: P(-12, 12, 0.5, 0, 'Pitch change', 'semitones') },
    presets: { Chipmunk: { semitones: 8 }, Helium: { semitones: 11 }, Deep: { semitones: -5 }, Giant: { semitones: -9 } },
  },
  robot: {
    label: 'Robot', params: { freqHz: P(20, 500, 1, 60, 'Buzz speed', 'Hz'), mixPct: P(0, 100, 1, 70, 'Mix', '%') },
    presets: { Classic: { freqHz: 60, mixPct: 75 }, Dalek: { freqHz: 30, mixPct: 90 }, Metal: { freqHz: 150, mixPct: 60 } },
  },
  distortion: {
    label: 'Distortion', params: { drivePct: P(0, 100, 1, 30, 'Drive', '%'), mixPct: P(0, 100, 1, 60, 'Mix', '%') },
    presets: { Crunch: { drivePct: 25, mixPct: 50 }, Grit: { drivePct: 55, mixPct: 60 }, Fuzz: { drivePct: 90, mixPct: 80 } },
  },
  radio: {
    label: 'Radio / phone', params: { lowHz: P(100, 1500, 10, 300, 'Low cut', 'Hz'), highHz: P(1500, 8000, 100, 3400, 'High cut', 'Hz') },
    presets: { Telephone: { lowHz: 300, highHz: 3400 }, Megaphone: { lowHz: 500, highHz: 4000 }, 'Old radio': { lowHz: 400, highHz: 3000 }, 'In a well': { lowHz: 250, highHz: 2500 } },
  },
  tremolo: {
    label: 'Tremolo', params: { depthPct: P(0, 100, 1, 50, 'Depth', '%'), freqHz: P(0.5, 20, 0.5, 5, 'Frequency', 'Hz') },
    presets: { Gentle: { depthPct: 30, freqHz: 4 }, Shaky: { depthPct: 60, freqHz: 8 }, Helicopter: { depthPct: 90, freqHz: 14 } },
  },
  chorus: {
    label: 'Chorus', params: { gainPct: P(0, 100, 1, 60, 'Gain', '%'), delayMs: P(5, 100, 1, 40, 'Delay time', 'ms'), rateHz: P(0.1, 5, 0.05, 0.5, 'Modulation frequency', 'Hz'), depthPct: P(0, 50, 1, 5, 'Modulation depth', '%') },
    presets: { Light: { gainPct: 40, delayMs: 25, rateHz: 0.4, depthPct: 4 }, Strong: { gainPct: 80, delayMs: 40, rateHz: 0.5, depthPct: 5 }, Wide: { gainPct: 70, delayMs: 60, rateHz: 0.3, depthPct: 12 } },
  },
};

export function defaultBlock(type) {
  const out = { type };
  for (const [k, p] of Object.entries(BLOCK_TYPES[type].params)) out[k] = p.def;
  return out;
}

// Keep only known effects, fill missing values and clamp everything into range.
export function normalizeBlock(b) {
  const def = BLOCK_TYPES[b?.type];
  if (!def) return null;
  const out = { type: b.type };
  for (const [k, p] of Object.entries(def.params)) out[k] = num(b[k], p.min, p.max, p.def);
  return out;
}
export function normalizeBlocks(list) {
  return (Array.isArray(list) ? list : []).map(normalizeBlock).filter(Boolean).slice(0, MAX_BLOCKS);
}

export const addBlock = (blocks, type) => (BLOCK_TYPES[type] && blocks.length < MAX_BLOCKS ? [...blocks, defaultBlock(type)] : blocks);
export const removeBlock = (blocks, index) => blocks.filter((_, i) => i !== index);
export const resetBlock = (blocks, index) => blocks.map((b, i) => (i === index ? defaultBlock(b.type) : b));
export const setBlockParam = (blocks, index, key, value) => normalizeBlocks(blocks.map((b, i) => (i === index ? { ...b, [key]: Number(value) } : b)));
export function applyBlockPreset(blocks, index, presetName) {
  const preset = BLOCK_TYPES[blocks[index]?.type]?.presets?.[presetName];
  return preset ? normalizeBlocks(blocks.map((b, i) => (i === index ? { ...b, ...preset } : b))) : blocks;
}
export function presetNameOf(block) {
  const presets = BLOCK_TYPES[block?.type]?.presets || {};
  return Object.keys(presets).find((n) => Object.entries(presets[n]).every(([k, v]) => block[k] === v)) || '';
}

export const chainSummary = (blocks) => (blocks.length ? blocks.map((b) => BLOCK_TYPES[b.type].label).join(' → ') : 'No effects (your own voice)');

// Audio-graph numbers for one effect, so the chain code has no maths of its own.
export function blockParams(b) {
  switch (b.type) {
    case 'amplify': return { gain: b.gainPct / 100 };
    case 'eq3': return { low: b.lowDb, mid: b.midDb, high: b.highDb };
    case 'reverb': return { seconds: b.seconds, wet: b.mixPct / 100 };
    case 'echo': return { time: b.timeMs / 1000, feedback: b.feedbackPct / 100, wet: b.mixPct / 100 };
    case 'pitch': {
      const r = Math.pow(2, b.semitones / 12);
      // The delay slides along a ramp: delay = base + gain * ramp. The pitch ratio is 1 - d(delay)/dt, so gain = (1 - r) * window,
      // and base lifts the ramp so the delay never goes below zero.
      return { bypass: b.semitones === 0, ratio: r, window: PITCH_WINDOW, gain: (1 - r) * PITCH_WINDOW, base: Math.max(0, (r - 1) * PITCH_WINDOW) };
    }
    case 'robot': return { freq: b.freqHz, wet: b.mixPct / 100 };
    case 'distortion': return { k: 1 + (b.drivePct / 100) * 40, wet: b.mixPct / 100 };
    case 'radio': return { low: b.lowHz, high: Math.max(b.highHz, b.lowHz + 200) };
    case 'tremolo': return { depth: b.depthPct / 100, freq: b.freqHz };
    case 'chorus': { const base = b.delayMs / 1000; return { wet: b.gainPct / 100, base, lfoHz: b.rateHz, lfoDepth: base * (b.depthPct / 100) }; }
    default: return {};
  }
}

export function distortionCurve(k, size = 1025) {
  const c = new Float32Array(size); const norm = Math.tanh(k) || 1;
  for (let i = 0; i < size; i++) c[i] = Math.tanh(k * ((i / (size - 1)) * 2 - 1)) / norm;
  return c;
}

// Extra seconds to render after the last sample so reverb and echo tails are not cut off (0.5 to 8 s).
export function tailSeconds(blocks) {
  let t = 0.5;
  for (const b of blocks) {
    if (b.type === 'reverb') t += b.seconds * (b.mixPct > 0 ? 1 : 0);
    if (b.type === 'echo' && b.mixPct > 0 && b.feedbackPct > 0) t += Math.min(5, (b.timeMs / 1000) * (1 + 6 * (b.feedbackPct / 100)));
    if (b.type === 'pitch') t += PITCH_WINDOW;
  }
  return Math.min(8, t);
}

const B = (type, over = {}) => ({ ...defaultBlock(type), ...over });

export const VOICE_CATEGORIES = ['Locations', 'Sci-Fi', 'Strange & Silly', 'Radio & phone', 'Singing', 'Custom'];

// Built-in voices. Each is a chain of effects the person can open and change.
export const VOICES = [
  { id: 'bathroom', name: 'Bathroom', category: 'Locations', blocks: [B('eq3', { lowDb: 2, midDb: 0, highDb: 3 }), B('reverb', { seconds: 0.6, mixPct: 35 })] },
  { id: 'cave', name: 'Cave', category: 'Locations', blocks: [B('eq3', { lowDb: 3, midDb: 0, highDb: -2 }), B('reverb', { seconds: 3.2, mixPct: 45 }), B('echo', { timeMs: 240, feedbackPct: 35, mixPct: 25 })] },
  { id: 'concert-hall', name: 'Concert Hall', category: 'Locations', blocks: [B('eq3', { lowDb: 2, midDb: -6, highDb: -12 }), B('reverb', { seconds: 2.6, mixPct: 55 })] },
  { id: 'grand-canyon', name: 'Grand Canyon', category: 'Locations', blocks: [B('echo', { timeMs: 1100, feedbackPct: 45, mixPct: 40 }), B('reverb', { seconds: 1.8, mixPct: 25 })] },
  { id: 'hangar', name: 'Hangar', category: 'Locations', blocks: [B('eq3', { lowDb: -2, midDb: 0, highDb: 2 }), B('reverb', { seconds: 2.2, mixPct: 45 }), B('echo', { timeMs: 90, feedbackPct: 25, mixPct: 20 })] },
  { id: 'well', name: 'Stuck in a Well', category: 'Locations', blocks: [B('radio', { lowHz: 250, highHz: 2500 }), B('reverb', { seconds: 1.2, mixPct: 50 }), B('echo', { timeMs: 160, feedbackPct: 50, mixPct: 30 })] },
  { id: 'chipmunk', name: 'Chipmunk', category: 'Strange & Silly', blocks: [B('pitch', { semitones: 8 })] },
  { id: 'helium', name: 'Helium', category: 'Strange & Silly', blocks: [B('pitch', { semitones: 11 })] },
  { id: 'deep', name: 'Deep Voice', category: 'Strange & Silly', blocks: [B('pitch', { semitones: -5 }), B('eq3', { lowDb: 4, midDb: 0, highDb: -2 })] },
  { id: 'giant', name: 'Giant', category: 'Strange & Silly', blocks: [B('pitch', { semitones: -9 }), B('eq3', { lowDb: 4, midDb: 0, highDb: -4 }), B('reverb', { seconds: 0.8, mixPct: 20 })] },
  { id: 'monster', name: 'Monster', category: 'Strange & Silly', blocks: [B('pitch', { semitones: -8 }), B('distortion', { drivePct: 35, mixPct: 40 }), B('reverb', { seconds: 1.2, mixPct: 25 })] },
  { id: 'robot', name: 'Robot', category: 'Sci-Fi', blocks: [B('robot', { freqHz: 60, mixPct: 75 }), B('eq3', { lowDb: 0, midDb: 2, highDb: 0 })] },
  { id: 'harsh-robot', name: 'Harsh Robot', category: 'Sci-Fi', blocks: [B('robot', { freqHz: 30, mixPct: 90 }), B('distortion', { drivePct: 20, mixPct: 30 })] },
  { id: 'alien', name: 'Alien', category: 'Sci-Fi', blocks: [B('pitch', { semitones: 3 }), B('robot', { freqHz: 180, mixPct: 45 }), B('echo', { timeMs: 120, feedbackPct: 30, mixPct: 20 })] },
  { id: 'astronaut', name: 'Astronaut', category: 'Sci-Fi', blocks: [B('radio', { lowHz: 400, highHz: 3500 }), B('distortion', { drivePct: 12, mixPct: 25 }), B('reverb', { seconds: 0.5, mixPct: 20 })] },
  { id: 'cyborg', name: 'Cyborg', category: 'Sci-Fi', blocks: [B('pitch', { semitones: -2 }), B('robot', { freqHz: 90, mixPct: 50 }), B('echo', { timeMs: 70, feedbackPct: 20, mixPct: 20 })] },
  { id: 'cartoon', name: 'Cartoon', category: 'Strange & Silly', blocks: [B('pitch', { semitones: 5 }), B('chorus', { gainPct: 40, delayMs: 25, rateHz: 0.4, depthPct: 4 })] },
  { id: 'ethereal', name: 'Ethereal', category: 'Strange & Silly', blocks: [B('chorus', { gainPct: 70, delayMs: 60, rateHz: 0.3, depthPct: 12 }), B('reverb', { seconds: 4.5, mixPct: 60 }), B('echo', { timeMs: 400, feedbackPct: 40, mixPct: 25 })] },
  { id: 'shaky', name: 'Shaky', category: 'Strange & Silly', blocks: [B('tremolo', { depthPct: 60, freqHz: 8 })] },
  { id: 'telephone', name: 'Telephone', category: 'Radio & phone', blocks: [B('radio', { lowHz: 300, highHz: 3400 }), B('distortion', { drivePct: 15, mixPct: 30 })] },
  { id: 'megaphone', name: 'Megaphone', category: 'Radio & phone', blocks: [B('radio', { lowHz: 500, highHz: 4000 }), B('distortion', { drivePct: 45, mixPct: 50 }), B('amplify', { gainPct: 120 })] },
  { id: 'old-radio', name: 'Old Radio', category: 'Radio & phone', blocks: [B('radio', { lowHz: 400, highHz: 3000 }), B('distortion', { drivePct: 25, mixPct: 40 }), B('reverb', { seconds: 0.4, mixPct: 15 })] },
  { id: 'studio-shine', name: 'Studio Shine', category: 'Singing', blocks: [B('eq3', { lowDb: 1, midDb: 0, highDb: 3 }), B('chorus', { gainPct: 40, delayMs: 25, rateHz: 0.4, depthPct: 4 }), B('reverb', { seconds: 1.4, mixPct: 20 })] },
  { id: 'wide-double', name: 'Wide Double', category: 'Singing', blocks: [B('chorus', { gainPct: 80, delayMs: 40, rateHz: 0.5, depthPct: 5 }), B('reverb', { seconds: 1.0, mixPct: 15 })] },
];

export const voicesIn = (category, custom = []) => [...VOICES, ...custom].filter((v) => v.category === category);
export const findVoice = (id, custom = []) => [...VOICES, ...custom].find((v) => v.id === id);

// "My voices": saved on this device for now.
export const CUSTOM_LIMIT = 30;
export function makeCustomVoice(name, blocks, existing = []) {
  const clean = String(name || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 30);
  if (!clean) return null;
  const base = `custom-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'voice'}`;
  let id = base; let n = 2;
  while (existing.some((v) => v.id === id)) id = `${base}-${n++}`;
  return { id, name: clean, category: 'Custom', blocks: normalizeBlocks(blocks) };
}
export function addCustomVoice(list, voice) {
  const withoutSame = list.filter((v) => v.name.toLowerCase() !== voice.name.toLowerCase());
  return [...withoutSame, voice].slice(-CUSTOM_LIMIT);
}
export function parseCustomVoices(json) {
  try {
    const raw = JSON.parse(json || '[]');
    return (Array.isArray(raw) ? raw : []).map((v) => makeCustomVoice(v?.name, v?.blocks)).filter(Boolean).map((v, i, all) => ({ ...v, id: v.id + (all.slice(0, i).some((o) => o.id === v.id) ? `-${i}` : '') })).slice(0, CUSTOM_LIMIT);
  } catch { return []; }
}
