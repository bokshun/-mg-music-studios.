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
  assert.equal(libraryFor('bass').length, 8);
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
