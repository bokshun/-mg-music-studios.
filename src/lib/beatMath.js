// Pure rules for the simple Create room. No sound is made here, so everything can be tested.
// A beat is a loop of 16 steps (one bar of sixteenth notes) on a few tracks.

export const STEPS = 16;
export const BPM_LIMITS = { min: 60, max: 180, default: 96 };

export const DRUM_ROWS = [
  { id: 'kick', label: 'Kick' },
  { id: 'snare', label: 'Snare' },
  { id: 'hat', label: 'Hi-hat' },
  { id: 'clap', label: 'Clap' },
];

// Notes the bass and keys tracks can use, as semitones above the key's root (a minor scale, two octaves for keys).
export const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
export const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function clampBpm(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return BPM_LIMITS.default;
  return Math.min(BPM_LIMITS.max, Math.max(BPM_LIMITS.min, n));
}

// Seconds for one sixteenth-note step.
export function stepSeconds(bpm) {
  return 60 / clampBpm(bpm) / 4;
}

export function loopSeconds(bpm, bars = 1) {
  return stepSeconds(bpm) * STEPS * bars;
}

const emptyRow = () => Array(STEPS).fill(false);
const emptyNotes = () => Array(STEPS).fill(null); // null = rest, otherwise a scale degree 0..6

// A beat is plain data (numbers, true/false, null), so it can be saved to Supabase and sent live to other
// people in a shared room without any conversion. `format` lets future versions read old saved beats.
export const BEAT_FORMAT = 1;

export function emptyBeat() {
  return {
    format: BEAT_FORMAT,
    drums: { kick: emptyRow(), snare: emptyRow(), hat: emptyRow(), clap: emptyRow() },
    bass: emptyNotes(), // scale degree per step
    keys: emptyNotes(),
  };
}

// A dancehall "one drop" starting point: kick and snare land together on beat 3, steady hats.
export function dancehallStarter() {
  const b = emptyBeat();
  for (let i = 0; i < STEPS; i += 2) b.drums.hat[i] = true;
  b.drums.kick[8] = true;
  b.drums.snare[8] = true;
  b.drums.clap[8] = true;
  b.bass[0] = 0; b.bass[6] = 0; b.bass[8] = 4; b.bass[12] = 3;
  b.keys[4] = 2; b.keys[10] = 2; b.keys[14] = 4;
  return b;
}

export function toggleDrum(beat, row, step) {
  if (!beat.drums[row] || step < 0 || step >= STEPS) return beat;
  const r = beat.drums[row].slice();
  r[step] = !r[step];
  return { ...beat, drums: { ...beat.drums, [row]: r } };
}

// Tapping a melodic step cycles: rest -> note you chose -> rest. Tapping with a different note changes it.
export function setNote(beat, track, step, degree) {
  if ((track !== 'bass' && track !== 'keys') || step < 0 || step >= STEPS) return beat;
  const row = beat[track].slice();
  row[step] = row[step] === degree ? null : degree;
  return { ...beat, [track]: row };
}

// Frequency of a scale degree. `octave` follows the usual naming, where A4 is 440 Hz.
export function degreeFrequency(keyIndex, degree, octave) {
  const semis = MINOR_SCALE[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);
  const midi = 12 * (octave + 1) + (((keyIndex % 12) + 12) % 12) + semis;
  return 440 * 2 ** ((midi - 69) / 12);
}

// Everything that should sound on a given step.
// Echo and reverb. Amounts run from 0 (none) to 1 (a lot). The echo repeats every dotted eighth note (3 steps).
export function clampFx(v) { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0; }
export function echoSeconds(bpm) { return Math.min(1.9, 3 * stepSeconds(bpm)); }
export function echoSendGain(v) { return clampFx(v) * 0.7; }
export function reverbSendGain(v) { return clampFx(v) * 1.2; }

// Drum kits: which sound each drum row uses. A row not listed keeps the classic sound.
export const DRUM_KITS = {
  '808': { kick: 'kick808' },
  latin: { kick: 'congaLow', snare: 'congaHigh', hat: 'shaker', clap: 'cowbell' },
  dry: { snare: 'rim', hat: 'shaker' },
};
export function drumVoice(kit, rowId) {
  return (DRUM_KITS[kit] || {})[rowId];
}

export function eventsAt(beat, step, { keyIndex = 0, mutes = {} } = {}) {
  const out = [];
  const v = beat.voices || {}; // optional sound choices per part, e.g. { drums: '808', bass: 'bass808', keys: 'pluck' }
  for (const { id } of DRUM_ROWS) {
    if (!mutes.drums && beat.drums[id][step]) out.push({ kind: id, voice: drumVoice(v.drums, id) });
  }
  if (!mutes.bass && beat.bass[step] !== null) out.push({ kind: 'bass', voice: v.bass, freq: degreeFrequency(keyIndex, beat.bass[step], 2) });
  if (!mutes.keys && beat.keys[step] !== null) out.push({ kind: 'keys', voice: v.keys, freq: degreeFrequency(keyIndex, beat.keys[step], 4) });
  return out;
}

export function countNotes(beat) {
  let n = 0;
  for (const { id } of DRUM_ROWS) n += beat.drums[id].filter(Boolean).length;
  n += beat.bass.filter((x) => x !== null).length;
  n += beat.keys.filter((x) => x !== null).length;
  return n;
}

export const TRACK_LIMITS = { volumeDb: { min: -24, max: 6 } };

// Starter beats: three ready-made samples to begin from. Everything in them can be changed.
export function chaChaStarter() {
  const b = emptyBeat();
  for (let i = 0; i < STEPS; i += 2) b.drums.hat[i] = true;
  b.drums.kick[0] = true; b.drums.kick[8] = true;
  b.drums.snare[4] = true; b.drums.snare[12] = true;
  b.drums.clap[12] = true; b.drums.clap[14] = true; b.drums.clap[15] = true; // cha-cha-cha
  b.bass[0] = 0; b.bass[4] = 4; b.bass[8] = 0; b.bass[12] = 3;
  b.keys[2] = 2; b.keys[6] = 2; b.keys[10] = 2; b.keys[14] = 4;
  return b;
}

export function rapStarter() {
  const b = emptyBeat();
  for (let i = 0; i < STEPS; i += 2) b.drums.hat[i] = true;
  b.drums.hat[15] = true;
  b.drums.kick[0] = true; b.drums.kick[6] = true; b.drums.kick[10] = true;
  b.drums.snare[4] = true; b.drums.snare[12] = true;
  b.bass[0] = 0; b.bass[6] = 0; b.bass[10] = 3;
  b.keys[0] = 4; b.keys[8] = 2;
  return b;
}

export function islandStarter() {
  const b = emptyBeat();
  for (let i = 2; i < STEPS; i += 4) b.drums.hat[i] = true;
  b.drums.kick[0] = true; b.drums.kick[8] = true;
  b.drums.snare[12] = true;
  b.drums.clap[4] = true;
  b.bass[0] = 0; b.bass[8] = 4;
  b.keys[2] = 2; b.keys[6] = 4; b.keys[10] = 2; b.keys[14] = 4; // ukulele-style strum
  return b;
}

export const STARTERS = [
  { id: 'chacha', label: 'Cha-cha', bpm: 120, make: chaChaStarter },
  { id: 'rap', label: 'Rap', bpm: 90, make: rapStarter },
  { id: 'island', label: 'Island', bpm: 100, make: islandStarter },
  { id: 'dancehall', label: 'Dancehall', bpm: 96, make: dancehallStarter },
];
