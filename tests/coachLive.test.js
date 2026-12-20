import test from 'node:test';
import assert from 'node:assert/strict';
import { midiToFreq } from '../src/lib/pitchMath.js';
import { noteAt, liveFrame, displayMidi, buildSingerTrack, phrasesFromBreaths, coachReport, READ_DT } from '../src/lib/coachLive.js';

const notes = [{ start: 0.5, end: 1.5, midi: 60 }, { start: 1.7, end: 2.7, midi: 64 }, { start: 3.5, end: 4.5, midi: 67 }];
const breaths = [{ at: 2.7, length: 0.8 }];
const target = { notes, breaths, duration: 6 };
const sing = (fn) => { const r = []; for (let t = 0; t < 6; t += READ_DT) { const m = fn(t); if (m) r.push({ t, hz: midiToFreq(m) }); } return r; };
const melody = (cents = 0, delay = 0) => (t) => { const u = t - delay; const n = notes.find((x) => u >= x.start && u < x.end); return n ? n.midi + cents / 100 : null; };

test('the current note, with a little slack at the edges', () => {
  assert.equal(noteAt(notes, 1.0).midi, 60); assert.equal(noteAt(notes, 0.47).midi, 60);
  assert.equal(noteAt(notes, 1.6), null); assert.equal(noteAt(notes, 3.0), null);
});

test('live colours: green on the note, yellow a little off, red way off, quiet and rest states', () => {
  assert.equal(liveFrame(notes, 1.0, midiToFreq(60)).grade, 'green');
  assert.equal(liveFrame(notes, 1.0, midiToFreq(60.8)).grade, 'yellow');
  assert.equal(liveFrame(notes, 1.0, midiToFreq(62)).grade, 'red');
  assert.equal(liveFrame(notes, 1.0, midiToFreq(48)).grade, 'green'); // an octave down is fine
  assert.equal(liveFrame(notes, 1.0, 0).state, 'quiet');
  assert.equal(liveFrame(notes, 3.0, 0).state, 'rest');
  assert.equal(liveFrame(notes, 3.0, 300).state, 'extra');
  assert.ok(Math.abs(liveFrame(notes, 1.0, midiToFreq(60.8)).cents - 80) < 1e-6);
});

test('display note sits next to the target; silence gives nothing', () => {
  assert.ok(Math.abs(displayMidi(midiToFreq(48.3), 60) - 60.3) < 1e-6);
  assert.equal(displayMidi(0, 60), null); assert.equal(displayMidi(200, NaN), null);
});

test('readings become a track with 50 ms frames', () => {
  const tr = buildSingerTrack([{ t: 0.5, hz: 220 }, { t: 99, hz: 220 }, { t: 1, hz: 0 }], 2);
  assert.ok(Math.abs(tr.hop / tr.sampleRate - READ_DT) < 1e-12);
  assert.equal(tr.freq[10], 220); assert.equal(tr.freq[20], 0); assert.equal(tr.freq.length, 41);
});

test('phrases split at breaths and every note is in exactly one', () => {
  const ph = phrasesFromBreaths(notes, breaths, 6);
  assert.equal(ph.length, 2); assert.equal(ph[0].end, ph[1].start);
  for (const n of notes) assert.equal(ph.filter((p) => n.start >= p.start && n.start < p.end).length, 1);
  assert.equal(phrasesFromBreaths(notes, [], 6).length, 1);
});

test('report: on-the-notes singer gets green and five stars; flat one gets a tip; silence gets zero; latency is honoured', () => {
  const good = coachReport(target, sing(melody(0, 0.1)), { latencySec: 0.1 });
  assert.equal(good.song.stars, 5); assert.equal(good.lines.length, 2); assert.ok(good.lines.every((l) => l.grade === 'green'));
  const flat = coachReport(target, sing(melody(-80, 0.1)), { latencySec: 0.1 });
  assert.ok(flat.lines[0].tips.join(' ').includes('flat'));
  const none = coachReport(target, [], { latencySec: 0.1 });
  assert.equal(none.song.stars, 0);
  const wrongDelay = coachReport(target, sing(melody(0, 0.4)), { latencySec: 0.1 });
  assert.ok(wrongDelay.lines.some((l) => l.tips.join(' ').includes('late')));
});

import { placeLyrics, takeTrimSeconds } from '../src/lib/coachLive.js';
import { parseLyrics } from '../src/lib/singAlong.js';

test('lyrics: lines match phrases when the counts agree, else spread along the singing; timed lyrics kept', () => {
  const two = placeLyrics(parseLyrics('Line one\nLine two'), target);
  assert.equal(two.length, 2); assert.ok(Math.abs(two[0].start - 0.5) < 1e-9 && Math.abs(two[1].start - 3.5) < 1e-9);
  const three = placeLyrics(parseLyrics('a long first line here\nsecond\nthird line'), target);
  assert.equal(three.length, 3); assert.ok(three[0].start >= 0.5 && three[2].end <= 4.5 + 1e-9 && three[1].start === three[0].end);
  const timed = placeLyrics(parseLyrics('[00:01.00] hello\n[00:03.00] world'), target);
  assert.equal(timed[0].start, 1);
  assert.deepEqual(placeLyrics(parseLyrics(''), target), []);
});

test('take trim: recorder start gap plus device delay, never negative', () => {
  assert.ok(Math.abs(takeTrimSeconds(0.15, 0.1) - 0.25) < 1e-12);
  assert.equal(takeTrimSeconds(-0.5, 0.1), 0);
});
