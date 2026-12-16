import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOOP_ROWS, LOOP_COLS, defaultGrid, libraryFor, emptyActive, emptyQueued, queueCell, queueColumn,
  stopAll, applyQueued, assembleBeat, cellState, setCell,
} from '../src/lib/loopMath.js';
import { eventsAt, countNotes } from '../src/lib/beatMath.js';

test('default grid has a loop in every square of the library, one row per part', () => {
  const g = defaultGrid();
  assert.equal(g.length, LOOP_ROWS.length);
  for (const row of g) { assert.equal(row.length, LOOP_COLS); assert.ok(row.every(Boolean)); }
  assert.ok(libraryFor('bass').length >= LOOP_COLS); // more loops than squares: the rest come from the More menu
});

test('tapping a square starts it, tapping again cancels, and a playing square stops at the next bar', () => {
  const g = defaultGrid();
  let q = queueCell(g, emptyActive(), emptyQueued(), 0, 1);
  assert.equal(q[0], 1);
  assert.equal(queueCell(g, emptyActive(), q, 0, 1)[0], undefined); // cancel a pending start
  const { active } = applyQueued(emptyActive(), q);
  assert.equal(active[0], 1);
  const stopQ = queueCell(g, active, emptyQueued(), 0, 1);
  assert.equal(stopQ[0], null);
  assert.equal(applyQueued(active, stopQ).active[0], null);
  assert.equal(queueCell(g, active, stopQ, 0, 1)[0], undefined); // cancel the pending stop
});

test('an empty square cannot be queued and a column starts every filled square in it', () => {
  const g = setCell(defaultGrid(), 1, 2, null);
  assert.deepEqual(queueCell(g, emptyActive(), emptyQueued(), 1, 2), emptyQueued());
  assert.deepEqual(queueColumn(g, emptyQueued(), 2), [2, undefined, 2]);
});

test('stop all only touches rows that are playing', () => {
  assert.deepEqual(stopAll([1, null, 3]), [null, undefined, null]);
});

test('assembleBeat puts the active loops together and carries the sound choice', () => {
  const g = defaultGrid();
  assert.equal(countNotes(assembleBeat(g, emptyActive())), 0);
  const b = assembleBeat(g, [4, 4, null]); // 808 Rap drums and 808 Rap bass
  assert.ok(b.drums.kick.some(Boolean));
  assert.ok(b.bass.some((x) => x !== null));
  assert.equal(b.keys.every((x) => x === null), true);
  assert.equal(b.voices.drums, '808');
  assert.equal(b.voices.bass, 'bass808');
  const ev = eventsAt(b, 0, {}).map((e) => e.voice).filter(Boolean);
  assert.ok(ev.includes('kick808') || ev.includes('bass808'));
});

test('cell state labels', () => {
  assert.equal(cellState([1, null, null], [undefined, 2, undefined], 0, 1), 'playing');
  assert.equal(cellState([1, null, null], [null, undefined, undefined], 0, 1), 'stopping');
  assert.equal(cellState([1, null, null], [undefined, 2, undefined], 1, 2), 'starting');
  assert.equal(cellState([1, null, null], emptyQueued(), 0, 3), 'idle');
});

import { drumVoice, DRUM_KITS, chaChaStarter } from '../src/lib/beatMath.js';
import { libraryFor as lib2, previewVoice, SOUNDS as S2 } from '../src/lib/loopMath.js';

test('every loop has a real sound name and a full 16-step pattern', () => {
  const known = new Set([undefined, '808', 'latin', 'dry', 'bass808', 'upright', 'synthbass', 'sub', 'pluck', 'bell', 'pad', 'piano', 'epiano', 'organ', 'marimba', 'steel', 'strings', 'synth', 'scratch']);
  for (const row of ['drums', 'bass', 'keys']) {
    for (const loop of lib2(row)) {
      assert.ok(known.has(loop.voice), loop.name);
      if (row !== 'drums') assert.equal(loop.data.length, 16, loop.name);
    }
  }
});

test('new instruments are in the library, including DJ scratch and steel drum', () => {
  const names = lib2('keys').map((l) => l.name).join('|');
  assert.match(names, /DJ Scratch/);
  assert.match(names, /Steel drum/);
  assert.match(names, /Marimba/);
  assert.ok(lib2('drums').some((l) => l.voice === 'latin'));
  assert.equal(S2.keys.scratch, 'scratch');
});

test('drum kits pick a sound per drum row and leave the rest classic', () => {
  assert.equal(drumVoice('808', 'kick'), 'kick808');
  assert.equal(drumVoice('808', 'snare'), undefined);
  assert.equal(drumVoice('latin', 'hat'), 'shaker');
  assert.equal(drumVoice(undefined, 'kick'), undefined);
  const b = chaChaStarter(); b.voices = { drums: 'latin' };
  const kinds = eventsAt(b, 0).map((e) => e.voice);
  assert.ok(kinds.includes('congaLow'));
  assert.ok(Object.keys(DRUM_KITS).length >= 3);
});

test('preview voice matches the chosen loop', () => {
  assert.equal(previewVoice(2, { voice: 'steel' }), 'steel');
  assert.equal(previewVoice(0, { voice: 'latin' }), 'congaHigh');
  assert.equal(previewVoice(0, { voice: '808' }), 'kick808');
  assert.equal(previewVoice(1, {}), undefined);
});
