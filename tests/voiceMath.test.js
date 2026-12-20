import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK_TYPES, VOICES, VOICE_CATEGORIES, MAX_BLOCKS, CUSTOM_LIMIT, PITCH_WINDOW,
  defaultBlock, normalizeBlock, normalizeBlocks, addBlock, removeBlock, resetBlock, setBlockParam, applyBlockPreset, presetNameOf,
  chainSummary, blockParams, distortionCurve, tailSeconds, voicesIn, findVoice, makeCustomVoice, addCustomVoice, parseCustomVoices,
} from '../src/lib/voiceMath.js';

test('every effect has defaults inside its own range and presets inside range', () => {
  for (const [type, def] of Object.entries(BLOCK_TYPES)) {
    const d = defaultBlock(type);
    for (const [k, p] of Object.entries(def.params)) { assert.ok(d[k] >= p.min && d[k] <= p.max, `${type}.${k}`); }
    for (const [name, preset] of Object.entries(def.presets)) {
      const n = normalizeBlock({ type, ...preset });
      for (const k of Object.keys(preset)) assert.equal(n[k], preset[k], `${type} preset ${name} ${k} out of range`);
    }
  }
});

test('built-in voices are valid, unique, grouped and never empty', () => {
  const ids = new Set();
  for (const v of VOICES) {
    assert.ok(!ids.has(v.id)); ids.add(v.id);
    assert.ok(VOICE_CATEGORIES.includes(v.category), v.id);
    assert.ok(v.blocks.length >= 1 && v.blocks.length <= MAX_BLOCKS);
    assert.deepEqual(normalizeBlocks(v.blocks), v.blocks, `${v.id} has out-of-range values`);
  }
  for (const c of VOICE_CATEGORIES.filter((c) => c !== 'Custom')) assert.ok(voicesIn(c).length > 0, c);
  assert.equal(chainSummary(findVoice('concert-hall').blocks), '3 Band Equalizer → Reverb');
});

test('normalizing drops unknown effects, fills gaps and clamps', () => {
  assert.equal(normalizeBlock({ type: 'nope' }), null);
  assert.deepEqual(normalizeBlock({ type: 'amplify', gainPct: 9999 }), { type: 'amplify', gainPct: 400 });
  assert.deepEqual(normalizeBlock({ type: 'amplify' }), { type: 'amplify', gainPct: 100 });
  assert.equal(normalizeBlock({ type: 'pitch', semitones: 'abc' }).semitones, 0);
  assert.equal(normalizeBlocks('nope').length, 0);
  assert.equal(normalizeBlocks(Array.from({ length: 30 }, () => ({ type: 'amplify' }))).length, MAX_BLOCKS);
});

test('add, remove, reset, set and presets edit a chain without touching the original', () => {
  const start = [defaultBlock('amplify')];
  const added = addBlock(start, 'tremolo');
  assert.equal(added.length, 2); assert.equal(start.length, 1);
  assert.equal(addBlock(start, 'bogus'), start);
  assert.equal(addBlock(Array.from({ length: MAX_BLOCKS }, () => defaultBlock('amplify')), 'echo').length, MAX_BLOCKS);
  assert.deepEqual(removeBlock(added, 0).map((b) => b.type), ['tremolo']);
  const set = setBlockParam(added, 1, 'depthPct', 80);
  assert.equal(set[1].depthPct, 80); assert.equal(added[1].depthPct, 50);
  assert.equal(setBlockParam(added, 1, 'depthPct', 5000)[1].depthPct, 100);
  assert.equal(resetBlock(set, 1)[1].depthPct, 50);
  const quarter = applyBlockPreset(start, 0, 'Quarter volume');
  assert.equal(quarter[0].gainPct, 25); assert.equal(presetNameOf(quarter[0]), 'Quarter volume');
  assert.equal(applyBlockPreset(start, 0, 'nope'), start);
});

test('pitch maths: 12 semitones doubles, -12 halves, 0 is bypassed, delay never goes negative', () => {
  assert.equal(blockParams({ type: 'pitch', semitones: 0 }).bypass, true);
  for (const st of [-12, -7.5, -1, 0.5, 5, 12]) {
    const p = blockParams({ type: 'pitch', semitones: st });
    assert.ok(Math.abs(p.ratio - 2 ** (st / 12)) < 1e-12);
    assert.ok(p.base >= 0);
    assert.ok(p.base + Math.min(0, p.gain) >= -1e-12, 'delay would go below zero');
    // the delay slope is what sets the pitch: ratio = 1 - gain / window
    assert.ok(Math.abs(1 - p.gain / PITCH_WINDOW - p.ratio) < 1e-12);
  }
});

test('effect parameters convert to audio-graph numbers', () => {
  assert.deepEqual(blockParams({ type: 'amplify', gainPct: 25 }), { gain: 0.25 });
  assert.deepEqual(blockParams({ type: 'tremolo', depthPct: 50, freqHz: 5 }), { depth: 0.5, freq: 5 });
  assert.equal(blockParams({ type: 'radio', lowHz: 1500, highHz: 1500 }).high, 1700);
  assert.equal(blockParams({ type: 'echo', timeMs: 500, feedbackPct: 40, mixPct: 20 }).time, 0.5);
});

test('distortion curve is odd-symmetric and bounded; tails are bounded', () => {
  const c = distortionCurve(20);
  assert.ok(c.every((v) => Math.abs(v) <= 1 + 1e-9));
  assert.ok(Math.abs(c[0] + c[c.length - 1]) < 1e-6);
  assert.equal(tailSeconds([]), 0.5);
  assert.ok(tailSeconds(findVoice('cave').blocks) > tailSeconds([]));
  assert.ok(tailSeconds(Array.from({ length: 12 }, () => ({ type: 'reverb', seconds: 6, mixPct: 100 }))) <= 8);
});

test('custom voices: names are cleaned, ids are unique, list is capped, bad JSON is ignored', () => {
  assert.equal(makeCustomVoice('   ', []), null);
  const a = makeCustomVoice('Chris <b>!</b>', [defaultBlock('echo')], []);
  assert.equal(a.name, 'Chris bb'); assert.equal(a.category, 'Custom');
  const same = makeCustomVoice('chris bb', [], [a]);
  assert.notEqual(same.id, a.id);
  let list = [];
  for (let i = 0; i < CUSTOM_LIMIT + 5; i++) list = addCustomVoice(list, makeCustomVoice(`Voice ${i}`, [], list));
  assert.equal(list.length, CUSTOM_LIMIT);
  const replaced = addCustomVoice([a], { ...a, blocks: [defaultBlock('robot')] });
  assert.equal(replaced.length, 1); assert.equal(replaced[0].blocks[0].type, 'robot');
  assert.deepEqual(parseCustomVoices('not json'), []);
  const parsed = parseCustomVoices(JSON.stringify([{ name: 'Mine', blocks: [{ type: 'amplify', gainPct: 999 }, { type: 'zzz' }] }]));
  assert.deepEqual(parsed[0].blocks, [{ type: 'amplify', gainPct: 400 }]);
  assert.equal(parseCustomVoices(JSON.stringify([{ name: 'A' }, { name: 'A' }])).length, 2);
});
