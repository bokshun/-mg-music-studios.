// Sing Coach milestone 2: build the target (the original singer's notes) from a vocal recording.
// Pure: takes mono samples, so it runs in Node tests and in the browser.
import { trackPitch, noteName } from './pitchMath.js';
import { segmentNotes, breathMarks } from './coachMath.js';

export const TARGET_MAX_MINUTES = 8;

export function checkTargetLength(seconds) {
  if (!(seconds > 0)) return 'That file has no sound in it.';
  if (seconds > TARGET_MAX_MINUTES * 60) return `Please use a vocal under ${TARGET_MAX_MINUTES} minutes.`;
  return '';
}

// How trustworthy the target looks, in plain words. A split vocal with bleed or heavy effects reads as "busy".
export function targetQuality(notes, voicedSeconds) {
  if (!notes.length) return { level: 'none', message: 'No singing was found. Is this the vocal on its own, without the music?' };
  if (notes.length < 4 || voicedSeconds < 3) return { level: 'few', message: 'Only a little singing was found. The coach will have little to compare.' };
  if (notes.length / voicedSeconds > 6) return { level: 'busy', message: 'This reads as very busy. It may still have music in it, or heavy effects on the voice. Scores may be less reliable.' };
  return { level: 'good', message: 'Looks good.' };
}

export function buildTarget(samples, sampleRate) {
  const track = trackPitch(samples, sampleRate);
  const notes = segmentNotes(track);
  const breaths = breathMarks(notes);
  const duration = samples.length / sampleRate;
  const voicedSeconds = notes.reduce((s, n) => s + (n.end - n.start), 0);
  const midis = notes.map((n) => n.midi);
  const low = midis.length ? Math.min(...midis) : null; const high = midis.length ? Math.max(...midis) : null;
  return {
    notes, breaths, duration, voicedSeconds,
    range: low === null ? null : { low: noteName(Math.round(low)), high: noteName(Math.round(high)), lowMidi: low, highMidi: high },
    quality: targetQuality(notes, voicedSeconds),
  };
}
