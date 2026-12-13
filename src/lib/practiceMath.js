// Pure helpers for the practice tools in the Vocal Practice Room: live note display, count-in beats,
// warm-up scales and section looping. No browser APIs and no dependencies, so they run under Node tests.

import { KEYS, SCALES, freqToMidi, nearestScaleMidi, noteName } from './pitchMath.js';

// What note is being sung, and how far off the target is.
// Target is, in order: a note you are being played (warm-up), else the nearest note of the chosen key and scale.
// Returns null when there is no pitch (silence, breath or noise).
export function liveNote(freq, { key = 'C', scale = 'Major', targetMidi = null } = {}) {
  if (!(freq > 0)) return null;
  const midi = freqToMidi(freq);
  const target = targetMidi !== null && targetMidi !== undefined ? targetMidi : nearestScaleMidi(midi, key, scale);
  const cents = Math.round((midi - target) * 100);
  return { midi, name: noteName(midi), target, targetName: noteName(target), cents, fromWarmup: targetMidi !== null && targetMidi !== undefined };
}

// How well in tune: 'good' within 15 cents, 'close' within 35, otherwise 'off'.
export function tuneStatus(cents) {
  const a = Math.abs(cents);
  return a <= 15 ? 'good' : a <= 35 ? 'close' : 'off';
}

// Warm-up scale as MIDI notes: up from the key's root at or above `startMidi`, over `octaves`, and back down.
export function scaleSequence(key, scale, startMidi, octaves = 1) {
  const steps = SCALES[scale];
  const rootPc = KEYS.indexOf(key);
  if (!steps || rootPc < 0) return [];
  let root = Math.round(startMidi);
  while (((root % 12) + 12) % 12 !== rootPc) root += 1;
  const up = [];
  for (let o = 0; o < octaves; o++) for (const s of steps) up.push(root + 12 * o + s);
  up.push(root + 12 * octaves);
  return [...up, ...up.slice(0, -1).reverse()];
}

// Times (seconds from `from`) of `count` beats at `bpm`.
export function beatTimes(bpm, count, from = 0) {
  const b = Math.min(240, Math.max(30, Number(bpm) || 90));
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => from + (i * 60) / b);
}

export function countInSeconds(bpm, beats) {
  const b = Math.min(240, Math.max(30, Number(bpm) || 90));
  return (Math.max(0, Math.floor(beats)) * 60) / b;
}

// Section loop: where to jump back to, or null. A loop needs a start, an end, and at least half a second between.
export function loopJump(now, a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  if (!(b - a >= 0.5)) return null;
  return now >= b ? a : null;
}

// Loop around one lyric line, with a little lead-in so you hear the start of the phrase.
export function loopForLine(line, { lead = 0.4, tail = 0.3 } = {}) {
  if (!line || line.start === undefined) return null;
  const end = line.end ?? line.start + 4;
  return { a: Math.max(0, line.start - lead), b: end + tail };
}
