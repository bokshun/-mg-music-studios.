// Sing Coach milestone 3: the live part. Pure helpers that turn mic readings into live colours and a final report.
import { midiToFreq, freqToMidi } from './pitchMath.js';
import { liveGrade, foldedCents, compareTake, scoreLines, scoreSong } from './coachMath.js';

export const READ_DT = 0.05; // seconds between live mic readings (20 a second)
export const DEFAULT_LATENCY = 0.1; // seconds: a first guess, adjustable on the screen

// The target note being sung at song time t (a little slack either side so the colour does not flicker at the edges).
export function noteAt(notes, t, slack = 0.05) {
  for (const n of notes) if (t >= n.start - slack && t < n.end + slack) return n;
  return null;
}

// What the screen shows right now. state: 'sing' (colour known), 'quiet' (a note is due, no voice heard), 'rest' (nothing due), 'extra' (voice during a rest).
export function liveFrame(notes, t, hz) {
  const n = noteAt(notes, t);
  if (!n) return { note: null, state: hz > 0 ? 'extra' : 'rest' };
  const g = liveGrade(hz, n.midi);
  return g ? { note: n, state: 'sing', ...g } : { note: n, state: 'quiet' };
}

// Where to draw the singer's dot: their pitch moved by whole octaves to sit next to the target note.
export function displayMidi(hz, targetMidi) {
  if (!(hz > 0) || !Number.isFinite(targetMidi)) return null;
  return targetMidi + foldedCents(freqToMidi(hz), targetMidi).cents / 100;
}

// Live readings [{ t, hz }] become a pitch track the scorer understands (hop and rate chosen so a frame is READ_DT long).
export function buildSingerTrack(readings, duration) {
  const n = Math.floor(duration / READ_DT) + 1;
  const freq = new Float32Array(n); const confidence = new Float32Array(n);
  for (const r of readings) {
    const i = Math.round(r.t / READ_DT);
    if (i >= 0 && i < n && r.hz > 0) { freq[i] = r.hz; confidence[i] = 0.9; }
  }
  return { hop: READ_DT * 16000, sampleRate: 16000, freq, confidence };
}

// Lines to grade: one per phrase, split where the original singer breathes. Every note falls in exactly one phrase.
export function phrasesFromBreaths(notes, breaths, duration) {
  const starts = [0, ...breaths.map((b) => b.at + b.length)].filter((s, i, a) => i === 0 || s > a[i - 1]);
  return starts.map((start, i) => ({ start, end: i + 1 < starts.length ? starts[i + 1] : Math.max(duration, notes.length ? notes[notes.length - 1].end + 1 : 1) }));
}

export function coachReport(target, readings, { latencySec = DEFAULT_LATENCY } = {}) {
  const track = buildSingerTrack(readings, target.duration);
  const results = compareTake(target.notes, track, { latencySec });
  const lines = scoreLines(results, phrasesFromBreaths(target.notes, target.breaths, target.duration)).filter((l) => l.notes.length);
  return { results, lines, song: scoreSong(results) };
}

export { midiToFreq };

// Where each lyric line goes. Timed lyrics (LRC or JSON) are used as they are. Plain lyrics are matched to the phrases when the
// counts agree, otherwise spread along the stretch where the original singer actually sings.
export function placeLyrics(parsed, target) {
  if (!parsed?.lines?.length) return [];
  if (parsed.timed) return parsed.lines;
  const phrases = phrasesFromBreaths(target.notes, target.breaths, target.duration).filter((p) => target.notes.some((n) => n.start >= p.start && n.start < p.end));
  if (phrases.length === parsed.lines.length) {
    return parsed.lines.map((l, i) => {
      const first = target.notes.find((n) => n.start >= phrases[i].start && n.start < phrases[i].end);
      const last = [...target.notes].reverse().find((n) => n.start >= phrases[i].start && n.start < phrases[i].end);
      return { text: l.text, start: first.start, end: last.end };
    });
  }
  const from = target.notes.length ? target.notes[0].start : 0;
  const to = target.notes.length ? target.notes[target.notes.length - 1].end : target.duration;
  let t = from; const weights = parsed.lines.map((l) => Math.max(8, l.text.length)); const sum = weights.reduce((a, b) => a + b, 0);
  return parsed.lines.map((l, i) => { const start = t; t += ((to - from) * weights[i]) / sum; return { text: l.text, start, end: t }; });
}

// How much of the start of the recording to drop so the take lines up with the music: the gap between starting the recorder
// and starting the music, plus the device delay.
export const takeTrimSeconds = (startGap, latencySec) => Math.max(0, startGap + latencySec);
