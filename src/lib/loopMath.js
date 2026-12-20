// Pure rules for the loop grid in the Create room (no sound here, so it can all be tested).
// The grid works like a set of loop pads: each row is a part (Drums, Bass, Keys), each square holds a loop
// for that part. Tapping a square starts it on the next bar; tapping it again stops it on the next bar.
import { STEPS, STARTERS, emptyBeat, drumVoice } from './beatMath.js';

export const LOOP_ROWS = [
  { id: 'drums', label: 'Drums', icon: '🥁' },
  { id: 'bass', label: 'Bass', icon: '🎸' },
  { id: 'keys', label: 'Keys', icon: '🎹' },
];
export const LOOP_COLS = 8;

// Sounds a part can use. `voice` is passed to the sound engine (see beatEngine.js playVoice).
export const SOUNDS = {
  drums: { classic: undefined, '808': '808', latin: 'latin', dry: 'dry' },
  bass: { saw: undefined, '808': 'bass808', upright: 'upright', synth: 'synthbass', sub: 'sub' },
  keys: {
    keys: undefined, ukulele: 'pluck', bell: 'bell', pad: 'pad', piano: 'piano', epiano: 'epiano', organ: 'organ',
    marimba: 'marimba', steel: 'steel', strings: 'strings', synth: 'synth', scratch: 'scratch',
  },
};

// Loops for each part: one per starter style, plus extra sound choices (808 kit, 808 bass, ukulele, pad, bell).
function scratchLoop(steps) { return steps.slice(0, STEPS); }

export function libraryFor(rowId) {
  const starter = (name) => STARTERS.find((s) => s.label === name).make();
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const base = STARTERS.map((s) => ({ name: s.label, data: copy(s.make()[rowId]) }));
  // Columns 5 to 8 mix the starters with other sounds, so each column still works as one little band.
  const extras = {
    drums: [
      { name: '808 Rap', data: copy(starter('Rap').drums), voice: SOUNDS.drums['808'] },
      { name: '808 Dancehall', data: copy(starter('Dancehall').drums), voice: SOUNDS.drums['808'] },
      { name: '808 Island', data: copy(starter('Island').drums), voice: SOUNDS.drums['808'] },
      { name: '808 Cha-cha', data: copy(starter('Cha-cha').drums), voice: SOUNDS.drums['808'] },
      { name: 'Congas Island', data: copy(starter('Island').drums), voice: SOUNDS.drums.latin },
      { name: 'Congas Cha-cha', data: copy(starter('Cha-cha').drums), voice: SOUNDS.drums.latin },
      { name: 'Congas Dancehall', data: copy(starter('Dancehall').drums), voice: SOUNDS.drums.latin },
      { name: 'Dry Rap', data: copy(starter('Rap').drums), voice: SOUNDS.drums.dry },
    ],
    bass: [
      { name: '808 Rap', data: copy(starter('Rap').bass), voice: SOUNDS.bass['808'] },
      { name: '808 Dancehall', data: copy(starter('Dancehall').bass), voice: SOUNDS.bass['808'] },
      { name: 'Upright Island', data: copy(starter('Island').bass), voice: SOUNDS.bass.upright },
      { name: 'Upright Cha-cha', data: copy(starter('Cha-cha').bass), voice: SOUNDS.bass.upright },
      { name: 'Synth Rap', data: copy(starter('Rap').bass), voice: SOUNDS.bass.synth },
      { name: 'Synth Dancehall', data: copy(starter('Dancehall').bass), voice: SOUNDS.bass.synth },
      { name: 'Sub Island', data: copy(starter('Island').bass), voice: SOUNDS.bass.sub },
      { name: 'Sub Cha-cha', data: copy(starter('Cha-cha').bass), voice: SOUNDS.bass.sub },
    ],
    keys: [
      { name: 'Pad Rap', data: copy(starter('Rap').keys), voice: SOUNDS.keys.pad },
      { name: 'Pad Dancehall', data: copy(starter('Dancehall').keys), voice: SOUNDS.keys.pad },
      { name: 'Ukulele Island', data: copy(starter('Island').keys), voice: SOUNDS.keys.ukulele },
      { name: 'Bell Cha-cha', data: copy(starter('Cha-cha').keys), voice: SOUNDS.keys.bell },
      { name: 'Piano Cha-cha', data: copy(starter('Cha-cha').keys), voice: SOUNDS.keys.piano },
      { name: 'Piano Rap', data: copy(starter('Rap').keys), voice: SOUNDS.keys.piano },
      { name: 'E-piano Dancehall', data: copy(starter('Dancehall').keys), voice: SOUNDS.keys.epiano },
      { name: 'Organ Island', data: copy(starter('Island').keys), voice: SOUNDS.keys.organ },
      { name: 'Steel drum Island', data: copy(starter('Island').keys), voice: SOUNDS.keys.steel },
      { name: 'Steel drum Cha-cha', data: copy(starter('Cha-cha').keys), voice: SOUNDS.keys.steel },
      { name: 'Marimba Island', data: copy(starter('Island').keys), voice: SOUNDS.keys.marimba },
      { name: 'Marimba Dancehall', data: copy(starter('Dancehall').keys), voice: SOUNDS.keys.marimba },
      { name: 'Strings Rap', data: copy(starter('Rap').keys), voice: SOUNDS.keys.strings },
      { name: 'Synth lead Dancehall', data: copy(starter('Dancehall').keys), voice: SOUNDS.keys.synth },
      { name: 'DJ Scratch Rap', data: scratchLoop([0, null, null, 3, null, null, 0, null, null, null, 3, null, 5, null, 3, null]), voice: SOUNDS.keys.scratch },
      { name: 'DJ Scratch Dancehall', data: scratchLoop([null, null, 0, null, 0, null, null, null, 4, null, null, 3, null, null, 0, 2]), voice: SOUNDS.keys.scratch },
    ],
  };
  return [...base, ...(extras[rowId] || [])];
}

export function emptyGrid(cols = LOOP_COLS) {
  return LOOP_ROWS.map(() => Array(cols).fill(null));
}

// The grid the room opens with: every loop in the library laid out in columns. Empty squares can be filled later.
export function defaultGrid(cols = LOOP_COLS) {
  const grid = emptyGrid(cols);
  LOOP_ROWS.forEach((row, r) => libraryFor(row.id).forEach((loop, c) => { if (c < cols) grid[r][c] = loop; }));
  return grid;
}

export function setCell(grid, row, col, loop) {
  return grid.map((cells, r) => (r === row ? cells.map((c, i) => (i === col ? loop : c)) : cells));
}

// `active` and `queued` hold one entry per row. active: column number or null (silent).
// queued: undefined (no change), null (stop at the next bar) or a column number (start at the next bar).
export function emptyActive() { return LOOP_ROWS.map(() => null); }
export function emptyQueued() { return LOOP_ROWS.map(() => undefined); }

export function queueCell(grid, active, queued, row, col) {
  if (!grid[row][col]) return queued;
  const next = queued.slice();
  if (queued[row] === col) next[row] = undefined; // cancel a pending start
  else if (active[row] === col && queued[row] === undefined) next[row] = null; // stop at the next bar
  else if (active[row] === col && queued[row] === null) next[row] = undefined; // cancel the pending stop
  else next[row] = col;
  return next;
}

// Start every filled square in one column together (the arrow buttons under the grid).
export function queueColumn(grid, queued, col) {
  return queued.map((q, r) => (grid[r][col] ? col : q));
}

export function stopAll(active) {
  return active.map((a) => (a === null ? undefined : null));
}

// At the start of a bar, pending changes take effect. Returns the new active list and a cleared queue.
export function applyQueued(active, queued) {
  return { active: active.map((a, r) => (queued[r] === undefined ? a : queued[r])), queued: emptyQueued() };
}

// The beat the engine plays right now: the active square of each row, put together.
export function assembleBeat(grid, active) {
  const b = emptyBeat();
  LOOP_ROWS.forEach((row, r) => {
    const cell = active[r] === null ? null : grid[r][active[r]];
    if (!cell) return;
    if (row.id === 'drums') b.drums = JSON.parse(JSON.stringify(cell.data));
    else b[row.id] = cell.data.slice(0, STEPS);
    if (cell.voice) { b.voices = { ...(b.voices || {}), [row.id]: cell.voice }; }
  });
  return b;
}

// Which squares to show as playing, waiting to start, or waiting to stop.
export function cellState(active, queued, row, col) {
  if (queued[row] === col) return 'starting';
  if (active[row] === col) return queued[row] === null ? 'stopping' : 'playing';
  return 'idle';
}

// The single sound to play when a loop is picked, so the person hears what they chose.
export function previewVoice(rowIndex, loop) {
  if (!loop || !loop.voice) return undefined;
  if (rowIndex === 0) return drumVoice(loop.voice, loop.voice === 'latin' ? 'snare' : 'kick');
  return loop.voice;
}
