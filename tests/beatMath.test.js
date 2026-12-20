import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STEPS, BPM_LIMITS, clampBpm, stepSeconds, loopSeconds, emptyBeat, dancehallStarter, STARTERS,
  toggleDrum, setNote, degreeFrequency, eventsAt, countNotes,
} from '../src/lib/beatMath.js';

test('tempo is kept in range and falls back to 96', () => {
  assert.equal(BPM_LIMITS.default, 96);
  assert.equal(clampBpm(10), 60);
  assert.equal(clampBpm(500), 180);
  assert.equal(clampBpm('97.4'), 97);
  assert.equal(clampBpm('abc'), 96);
});

test('step and loop length follow the tempo', () => {
  assert.ok(Math.abs(stepSeconds(120) - 0.125) < 1e-9);
  assert.ok(Math.abs(loopSeconds(120, 1) - 2) < 1e-9); // 16 steps of 0.125 s
  assert.ok(Math.abs(loopSeconds(96, 4) - 10) < 1e-9);
});

test('toggling a drum step changes only that step and leaves the old beat alone', () => {
  const a = emptyBeat();
  const b = toggleDrum(a, 'kick', 3);
  assert.equal(b.drums.kick[3], true);
  assert.equal(a.drums.kick[3], false);
  assert.equal(b.drums.snare[3], false);
  assert.equal(toggleDrum(b, 'kick', 3).drums.kick[3], false);
  assert.equal(toggleDrum(a, 'nope', 3), a);
  assert.equal(toggleDrum(a, 'kick', STEPS), a);
});

test('melodic taps place, change and remove a note', () => {
  let b = emptyBeat();
  b = setNote(b, 'bass', 0, 2); assert.equal(b.bass[0], 2);
  b = setNote(b, 'bass', 0, 4); assert.equal(b.bass[0], 4);
  b = setNote(b, 'bass', 0, 4); assert.equal(b.bass[0], null);
  assert.equal(setNote(b, 'drums', 0, 1), b);
});

test('note frequencies are right (A4 = 440 Hz, an octave doubles)', () => {
  const A = 9;
  assert.ok(Math.abs(degreeFrequency(A, 0, 4) - 440) < 1e-6);
  assert.ok(Math.abs(degreeFrequency(A, 0, 5) - 880) < 1e-6);
  assert.ok(Math.abs(degreeFrequency(A, 7, 4) - 880) < 1e-6); // degree 7 is the next octave up
  assert.ok(Math.abs(degreeFrequency(0, 0, 4) - 261.6256) < 1e-3); // middle C
});

test('the dancehall starter puts kick and snare together on beat 3 and is not empty', () => {
  const b = dancehallStarter();
  assert.equal(b.drums.kick[8], true); assert.equal(b.drums.snare[8], true);
  assert.equal(b.drums.kick[0], false);
  assert.ok(countNotes(b) > 8);
});

test('eventsAt lists what sounds on a step and respects mutes', () => {
  const b = dancehallStarter();
  const kinds = eventsAt(b, 8).map((e) => e.kind).sort();
  assert.deepEqual(kinds, ['bass', 'clap', 'hat', 'kick', 'snare']);
  assert.deepEqual(eventsAt(b, 8, { mutes: { drums: true } }).map((e) => e.kind), ['bass']);
  assert.equal(eventsAt(b, 8, { mutes: { drums: true, bass: true } }).length, 0);
  const bass = eventsAt(b, 0).find((e) => e.kind === 'bass');
  assert.ok(Math.abs(bass.freq - degreeFrequency(0, 0, 2)) < 1e-9);
});

test('a beat is plain data: it survives JSON and carries a format number for future saves', () => {
  const b = dancehallStarter();
  assert.equal(b.format, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(b)), b);
  assert.equal(toggleDrum(b, 'kick', 0).format, 1);
});

test('every starter beat has sound and a legal tempo', () => {
  assert.equal(STARTERS.length, 4);
  for (const s of STARTERS) {
    const b = s.make();
    assert.ok(countNotes(b) > 0 || b.drums.kick.some(Boolean), s.id);
    assert.equal(clampBpm(s.bpm), s.bpm, s.id);
    assert.equal(b.format, 1);
  }
});

import { clampFx, echoSeconds, echoSendGain, reverbSendGain } from '../src/lib/beatMath.js';
test('echo and reverb amounts are kept between 0 and 1 and the echo follows the tempo', () => {
  assert.equal(clampFx(-2), 0); assert.equal(clampFx(5), 1); assert.equal(clampFx('abc'), 0); assert.equal(clampFx(0.4), 0.4);
  assert.equal(echoSendGain(0), 0); assert.ok(echoSendGain(1) > 0); assert.ok(reverbSendGain(1) > reverbSendGain(0.5));
  assert.ok(echoSeconds(60) <= 1.9); assert.ok(echoSeconds(180) < echoSeconds(90)); // faster tempo, shorter echo
});
