import test from 'node:test';
import assert from 'node:assert/strict';
import { midiToFreq } from '../src/lib/pitchMath.js';
import {
  segmentNotes, breathMarks, foldedCents, gradeFor, liveGrade, compareTake, noteScore, starsFor, lineGrade, scoreLines, scoreSong, coachTips, medianOffset, frameSeconds,
} from '../src/lib/coachMath.js';

const HOP = 512, SR = 16000, DT = HOP / SR;
// Build a pitch track from [startSec, endSec, midi, opts] pieces. opts: { cents, vibrato, sag }
function track(pieces, seconds = 6) {
  const n = Math.floor(seconds / DT); const freq = new Float32Array(n); const confidence = new Float32Array(n);
  for (const [s, e, midi, o = {}] of pieces) {
    for (let i = Math.floor(s / DT); i < Math.min(n, Math.floor(e / DT)); i++) {
      const t = i * DT; const u = (t - s) / (e - s);
      let m = midi + (o.cents || 0) / 100 + (o.vibrato ? 0.3 * Math.sin(2 * Math.PI * 5.5 * t) : 0) - (o.sag ? o.sag * u * u / 100 : 0);
      freq[i] = midiToFreq(m); confidence[i] = 0.9;
    }
  }
  return { hop: HOP, sampleRate: SR, freq, confidence };
}
const TARGET = track([[0.5, 1.5, 60], [1.7, 2.7, 64], [3.5, 4.5, 67]]); // C4, E4 (short rest), G4 after a 0.8 s rest
const notes = segmentNotes(TARGET);

test('segmenting the original singer gives the notes and the breath marks', () => {
  assert.equal(notes.length, 3);
  assert.deepEqual(notes.map((n) => Math.round(n.midi)), [60, 64, 67]);
  assert.ok(Math.abs(notes[0].start - 0.5) < 0.06 && Math.abs(notes[0].end - 1.5) < 0.06);
  const marks = breathMarks(notes);
  assert.equal(marks.length, 1); assert.ok(Math.abs(marks[0].at - 2.7) < 0.06 && marks[0].length > 0.7);
});

test('a slide inside one sustained note splits it; short blips are ignored; confidence filters', () => {
  assert.equal(segmentNotes(track([[0.2, 0.8, 60], [0.8, 1.4, 64]])).length, 2);
  assert.equal(segmentNotes(track([[0.5, 0.55, 60]])).length, 0);
  const t = track([[0.5, 1.5, 60]]); t.confidence.fill(0.2);
  assert.equal(segmentNotes(t).length, 0);
  assert.equal(segmentNotes(track([])).length, 0);
});

test('cents are folded by whole octaves and graded green, yellow, red', () => {
  assert.deepEqual(foldedCents(48, 60), { cents: 0, octaves: -1 });
  assert.equal(foldedCents(72.4, 60).octaves, 1);
  assert.ok(Math.abs(foldedCents(60.4, 60).cents - 40) < 1e-9);
  assert.deepEqual(['green', 'green', 'yellow', 'yellow', 'red'], [0, 50, 51, 120, 121].map(gradeFor));
  assert.equal(liveGrade(0, 60), null); assert.equal(liveGrade(midiToFreq(60), NaN), null);
  assert.equal(liveGrade(midiToFreq(60.3), 60).grade, 'green');
  assert.equal(liveGrade(midiToFreq(61.5), 60).grade, 'red');
});

test('a singer on the notes (with vibrato) is green with five stars', () => {
  const r = compareTake(notes, track([[0.5, 1.5, 60, { vibrato: 1 }], [1.7, 2.7, 64, { vibrato: 1 }], [3.5, 4.5, 67, { vibrato: 1 }]]));
  assert.ok(r.every((n) => n.grade === 'green' && !n.missed));
  assert.ok(r.every((n) => Math.abs(n.lateSec) < 0.1));
  assert.equal(scoreSong(r).stars, 5);
});

test('flat and sharp singers get the right colour, sign and tip', () => {
  const flat = compareTake(notes, track([[0.5, 1.5, 60, { cents: -80 }], [1.7, 2.7, 64, { cents: -80 }], [3.5, 4.5, 67, { cents: -80 }]]));
  assert.ok(flat.every((n) => n.grade === 'yellow' && n.cents < -70 && n.cents > -90));
  const [line] = scoreLines(flat, [{ start: 0, end: 5 }]);
  assert.ok(line.tips[0].includes('flat'));
  const sharp = compareTake(notes, track([[0.5, 1.5, 60, { cents: 200 }], [1.7, 2.7, 64, { cents: 200 }], [3.5, 4.5, 67, { cents: 200 }]]));
  assert.ok(sharp.every((n) => n.grade === 'red'));
  assert.ok(scoreLines(sharp, [{ start: 0, end: 5 }])[0].tips[0].includes('sharp'));
});

test('an octave lower is not a mistake, and the tip says so', () => {
  const r = compareTake(notes, track([[0.5, 1.5, 48], [1.7, 2.7, 52], [3.5, 4.5, 55]]));
  assert.ok(r.every((n) => n.grade === 'green' && n.octaves === -1));
  assert.ok(scoreLines(r, [{ start: 0, end: 5 }])[0].tips[0].includes('octave lower'));
});

test('silence is missed and scores zero; half missed gives the louder-please tip', () => {
  const none = compareTake(notes, track([]));
  assert.ok(none.every((n) => n.missed && n.grade === 'red' && n.score === 0));
  assert.equal(scoreSong(none).stars, 0);
  const half = compareTake(notes, track([[0.5, 1.5, 60]]));
  assert.ok(coachTips({ notes: half, score: 40 })[0].includes('not picked up'));
});

test('late entries are measured, and the calibrated delay is not blamed on the singer', () => {
  const late = track([[0.8, 1.5, 60], [2.0, 2.7, 64], [3.8, 4.5, 67]]); // each starts 0.3 s after the target
  const r = compareTake(notes, late);
  assert.ok(r.every((n) => n.lateSec > 0.2 && n.lateSec < 0.4));
  assert.ok(scoreLines(r, [{ start: 0, end: 5 }])[0].tips.some((t) => t.includes('late')));
  const delayed = track([[0.7, 1.7, 60], [1.9, 2.9, 64], [3.7, 4.7, 67]]); // whole take 0.2 s late
  const fixed = compareTake(notes, delayed, { latencySec: 0.2 });
  assert.ok(fixed.every((n) => Math.abs(n.lateSec) < 0.1 && n.grade === 'green'));
});

test('notes that sag at the end are caught as drift', () => {
  const r = compareTake(notes, track([[0.5, 1.5, 60, { sag: 90 }], [1.7, 2.7, 64, { sag: 90 }], [3.5, 4.5, 67, { sag: 90 }]]));
  assert.ok(r.every((n) => n.drift < -25));
  assert.ok(coachTips({ notes: r, score: 80 }).some((t) => t.includes('sag')));
});

test('scores: shape of the curve, stars, line grouping, empty lines, at most two tips', () => {
  assert.equal(noteScore(0), 100); assert.equal(noteScore(15), 100); assert.equal(noteScore(150), 0); assert.equal(noteScore(500), 0);
  assert.ok(noteScore(60) < noteScore(30));
  assert.deepEqual([95, 85, 75, 55, 30, 5].map(starsFor), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual([80, 50, 10].map(lineGrade), ['green', 'yellow', 'red']);
  const r = compareTake(notes, track([[0.5, 1.5, 60], [1.7, 2.7, 64, { cents: 200 }]]));
  const lines = scoreLines(r, [{ start: 0, end: 3 }, { start: 3, end: 5 }, { start: 5, end: 6 }]);
  assert.equal(lines[0].notes.length, 2); assert.equal(lines[1].notes.length, 1); assert.equal(lines[2].score, null);
  assert.ok(lines.every((l) => !l.tips || l.tips.length <= 2));
  assert.equal(scoreSong([]), null);
});

test('delay calibration: median offset, robust to one wild tap, clamped', () => {
  assert.ok(Math.abs(medianOffset([1, 2, 3, 4], [1.2, 2.21, 3.19, 5.5]) - 0.205) < 1e-9);
  assert.equal(medianOffset([], []), 0);
  assert.equal(medianOffset([0], [9]), 1);
  assert.ok(frameSeconds(TARGET) === DT);
});
