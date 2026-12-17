// Sing Coach: pure scoring rules. Compares a singer's pitch line with the original singer's notes.
// Tracks come from trackPitch(): { hop, sampleRate, freq: Float32Array (0 = no pitch), confidence }.
// No browser APIs here, so it is all tested in Node.
import { freqToMidi } from './pitchMath.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Colour thresholds in cents (100 cents = one semitone). Green: right there. Yellow: a little far. Red: way out.
export const GRADE_CENTS = { green: 50, yellow: 120 };
export const MIN_CONFIDENCE = 0.5;

export const frameSeconds = (track) => track.hop / track.sampleRate;
export const frameTime = (track, i) => (i * track.hop) / track.sampleRate;

// MIDI note per frame, or null where there is no clear pitch.
export function trackMidi(track, minConfidence = MIN_CONFIDENCE) {
  const out = new Array(track.freq.length).fill(null);
  for (let i = 0; i < track.freq.length; i++) {
    if (track.freq[i] > 0 && (!track.confidence || track.confidence[i] >= minConfidence)) out[i] = freqToMidi(track.freq[i]);
  }
  return out;
}

// The target: turn the original singer's pitch line into notes { start, end, midi } (seconds, MIDI number).
// A note ends when the pitch moves more than `splitCents` from the note so far, or the voice stops for more than `gapFrames` frames.
export function segmentNotes(track, { minNoteSec = 0.12, splitCents = 70, gapFrames = 2, minConfidence = MIN_CONFIDENCE } = {}) {
  const midi = trackMidi(track, minConfidence); const dt = frameSeconds(track); const notes = [];
  let group = null; let gap = 0;
  const close = () => {
    if (!group) return;
    const end = group.lastVoiced + 1;
    if ((end - group.start) * dt >= minNoteSec) notes.push({ start: group.start * dt, end: end * dt, midi: median(group.values) });
    group = null; gap = 0;
  };
  for (let i = 0; i < midi.length; i++) {
    const m = midi[i];
    if (m === null) { if (group && ++gap > gapFrames) close(); continue; }
    if (group && Math.abs(m - median(group.values)) * 100 > splitCents) close();
    if (!group) group = { start: i, values: [], lastVoiced: i };
    group.values.push(m); group.lastVoiced = i; gap = 0;
  }
  close();
  return notes;
}

// Places to breathe: rests between notes that are at least `minRestSec` long.
export function breathMarks(notes, minRestSec = 0.4) {
  const marks = [];
  for (let i = 1; i < notes.length; i++) {
    const rest = notes[i].start - notes[i - 1].end;
    if (rest >= minRestSec) marks.push({ at: notes[i - 1].end, length: rest });
  }
  return marks;
}

// Error of a singer's note against the target note, in cents, ignoring whole octaves.
export function foldedCents(singerMidi, targetMidi) {
  const raw = (singerMidi - targetMidi) * 100;
  const octaves = Math.round(raw / 1200);
  return { cents: raw - 1200 * octaves, octaves };
}

export const gradeFor = (absCents) => (absCents <= GRADE_CENTS.green ? 'green' : absCents <= GRADE_CENTS.yellow ? 'yellow' : 'red');

// Live colour for the ribbon: one reading against the note the original singer is on right now.
export function liveGrade(singerHz, targetMidi) {
  if (!(singerHz > 0) || !Number.isFinite(targetMidi)) return null;
  const { cents } = foldedCents(freqToMidi(singerHz), targetMidi);
  return { cents, grade: gradeFor(Math.abs(cents)) };
}

// Compare the singer's whole take with the target notes.
// latencySec: how late the singer's audio arrives (measured by a calibration step), so the singer is not blamed for it.
export function compareTake(notes, singerTrack, { latencySec = 0, minConfidence = MIN_CONFIDENCE } = {}) {
  const midi = trackMidi(singerTrack, minConfidence); const dt = frameSeconds(singerTrack);
  const at = (t) => Math.round((t + latencySec) / dt); // singer frame for song time t
  return notes.map((n, k) => {
    const i0 = Math.max(0, at(n.start)); const i1 = Math.min(midi.length - 1, at(n.end) - 1);
    const total = Math.max(1, i1 - i0 + 1);
    const attack = Math.round(Math.min(0.1, (n.end - n.start) * 0.2) / dt); // ignore the first moments while the voice settles
    const raws = []; const times = [];
    for (let i = i0; i <= i1; i++) if (midi[i] !== null) { raws.push((midi[i] - n.midi) * 100); times.push(i - i0); }
    const voicedPct = raws.length / total;
    if (voicedPct < 0.3 || raws.length < 2) return { ...n, missed: true, cents: null, grade: 'red', voicedPct, lateSec: null, drift: null, octaves: 0, score: 0 };
    const octaves = Math.round(median(raws) / 1200);
    const folded = raws.map((r) => r - 1200 * octaves);
    const settled = folded.filter((_, k) => times[k] >= attack);
    const cents = median(settled.length ? settled : folded);
    const third = Math.max(1, Math.floor(folded.length / 3));
    const drift = folded.length >= 6 ? median(folded.slice(-third)) - median(folded.slice(0, third)) : 0;
    // Onset: how long after the note began (plus allowance for latency) did the singer's voice start? Looked for from 0.25 s early.
    // The search starts halfway through the rest before the note, so the tail of the previous note is never mistaken for an early start.
    const from = k === 0 ? n.start - 0.25 : Math.max(n.start - 0.25, (notes[k - 1].end + n.start) / 2);
    const early = Math.max(0, at(from)); let first = -1;
    for (let i = early; i <= i1; i++) if (midi[i] !== null) { first = i; break; }
    const lateSec = first < 0 ? null : first * dt - latencySec - n.start;
    const abs = Math.abs(cents);
    return { ...n, missed: false, cents, grade: gradeFor(abs), voicedPct, lateSec, drift, octaves, score: noteScore(abs) };
  });
}

// 100 when within 15 cents, falling in a straight line to 0 at 150 cents.
export const noteScore = (absCents) => clamp(100 * (1 - (absCents - 15) / 135), 0, 100);

export function starsFor(score) { return score >= 90 ? 5 : score >= 80 ? 4 : score >= 70 ? 3 : score >= 50 ? 2 : score >= 25 ? 1 : 0; }
export const lineGrade = (score) => (score >= 75 ? 'green' : score >= 45 ? 'yellow' : 'red');

const weighted = (items) => {
  const w = items.reduce((s, n) => s + (n.end - n.start), 0);
  return w > 0 ? items.reduce((s, n) => s + n.score * (n.end - n.start), 0) / w : null;
};

// Group note results into lyric lines ({ start, end } in seconds); a note belongs to the line it starts in.
export function scoreLines(results, lines) {
  return lines.map((line, index) => {
    const notes = results.filter((n) => n.start >= line.start && n.start < line.end);
    const score = weighted(notes);
    const out = { index, start: line.start, end: line.end, notes, score: score === null ? null : Math.round(score) };
    if (out.score !== null) { out.stars = starsFor(out.score); out.grade = lineGrade(out.score); out.tips = coachTips(out); }
    return out;
  });
}

export function scoreSong(results) {
  const s = weighted(results);
  return s === null ? null : { score: Math.round(s), stars: starsFor(s), grade: lineGrade(s), green: results.filter((n) => n.grade === 'green').length, total: results.length };
}

// Plain-words tips from the rules, most useful first, at most two. Kind, not harsh.
export function coachTips(line) {
  const heard = line.notes.filter((n) => !n.missed);
  const tips = [];
  const missedShare = line.notes.length ? 1 - heard.length / line.notes.length : 0;
  if (missedShare >= 0.4) tips.push('Some notes were not picked up. Sing every word, and a little louder or closer to the microphone.');
  if (heard.length) {
    const oct = median(heard.map((n) => n.octaves));
    if (oct <= -1) tips.push('You are singing an octave lower than the singer. That is fine for your voice. The colours already allow for it.');
    else if (oct >= 1) tips.push('You are singing an octave higher than the singer. That is fine for your voice. The colours already allow for it.');
    const lean = median(heard.map((n) => n.cents));
    if (lean <= -25) tips.push(`About ${Math.round(-lean)} cents flat on this line. Aim a little higher and keep it steady.`);
    else if (lean >= 25) tips.push(`About ${Math.round(lean)} cents sharp on this line. Relax and come down a touch.`);
    const drift = median(heard.map((n) => n.drift));
    if (drift <= -25) tips.push('Your notes sag toward the end. Keep your breath support until the note is finished.');
    else if (drift >= 25) tips.push('Your notes creep up toward the end. Stay relaxed and let them settle.');
    const lates = heard.map((n) => n.lateSec).filter((v) => v !== null);
    const late = median(lates);
    if (late !== null && late >= 0.15) tips.push('You come in a little late. Breathe at the mark, then start right on the beat.');
    else if (late !== null && late <= -0.15) tips.push('You come in a little early. Wait for the beat, then start.');
  }
  if (!tips.length && line.score >= 90) tips.push('Nice. You are right on the notes.');
  if (!tips.length) tips.push('Close. Keep going and loop this line a few times.');
  return tips.slice(0, 2);
}

// Delay calibration: when beats were expected and when they were heard (seconds). Returns the typical delay.
export function medianOffset(expected, heard) {
  const n = Math.min(expected.length, heard.length);
  const d = []; for (let i = 0; i < n; i++) d.push(heard[i] - expected[i]);
  const m = median(d);
  return m === null ? 0 : clamp(m, -0.5, 1);
}
