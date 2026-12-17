import test from 'node:test';
import assert from 'node:assert/strict';
import { RACK_EFFECTS, RACK_ORDER, defaultRack, normalizeRack, applyPreset, resetEffect, presetNameOf, anyOn, stageParams, distortionCurve, gateStep } from '../src/lib/vocalRack.js';

test('every effect starts switched off, so the Vocal Room sounds as before', () => {
  const rack = defaultRack();
  assert.equal(anyOn(rack), false);
  assert.deepEqual(RACK_ORDER.sort(), Object.keys(RACK_EFFECTS).sort());
  assert.equal(anyOn(normalizeRack()), false);
});

test('settings are clamped into range and bad input is replaced by the defaults', () => {
  const r = normalizeRack({ chorus: { on: true, gainPct: 500, delayMs: -4, rateHz: 'x' }, flanger: { on: 'yes' } });
  assert.equal(r.chorus.on, true); assert.equal(r.chorus.gainPct, 100); assert.equal(r.chorus.delayMs, 5);
  assert.equal(r.chorus.rateHz, RACK_EFFECTS.chorus.params.rateHz.def);
  assert.equal(r.flanger.on, false); // only a real true switches an effect on
});

test('every preset sits inside its own ranges and is recognised by name', () => {
  for (const [name, def] of Object.entries(RACK_EFFECTS)) {
    for (const [pn, values] of Object.entries(def.presets)) {
      const e = applyPreset(defaultRack(), name, pn)[name];
      for (const [k, v] of Object.entries(values)) assert.equal(e[k], v, `${name} ${pn} ${k}`);
      assert.equal(presetNameOf(e, name), pn);
    }
  }
  assert.equal(presetNameOf({ ...defaultRack().chorus, gainPct: 1 }, 'chorus'), '');
});

test('the Strong chorus preset matches the DeskFX-style values and Reset keeps the power switch', () => {
  const s = applyPreset(defaultRack(), 'chorus', 'Strong').chorus;
  assert.deepEqual([s.gainPct, s.delayMs, s.rateHz, s.depthPct], [80, 40, 0.5, 5]);
  const on = { ...applyPreset(defaultRack(), 'chorus', 'Strong'), chorus: { ...s, on: true } };
  const back = resetEffect(on, 'chorus').chorus;
  assert.equal(back.on, true); assert.equal(back.gainPct, RACK_EFFECTS.chorus.params.gainPct.def);
});

test('audio numbers: chorus swing is a share of the delay, tremolo stays between 1 - depth and 1, long echo reaches 2.6 s', () => {
  const c = stageParams('chorus', { ...defaultRack().chorus, delayMs: 40, depthPct: 5 });
  assert.ok(Math.abs(c.lfoDepth - 0.002) < 1e-9);
  const t = stageParams('tremolo', { rateHz: 5, depthPct: 60 });
  assert.ok(Math.abs((t.base + t.lfoDepth) - 1) < 1e-9); assert.ok(Math.abs((t.base - t.lfoDepth) - 0.4) < 1e-9);
  const f = stageParams('flanger', { delayMs: 1, feedbackPct: 50, rateHz: 1, depthMs: 5 });
  assert.ok(f.lfoDepth < f.baseDelay); // the delay can never swing below zero
  const v = stageParams('vibrato', { rateHz: 5, depthPct: 100 }); assert.ok(v.lfoDepth < v.baseDelay);
  assert.equal(stageParams('longEcho', applyPreset(defaultRack(), 'longEcho', 'Canyon').longEcho).time, 2.634);
  assert.ok(RACK_EFFECTS.longEcho.params.timeMs.max <= 3200 / 1.0);
});

test('distortion curve is smooth, symmetric and never passes 1', () => {
  const c = distortionCurve(20);
  assert.ok(Math.max(...c) <= 1 + 1e-6); assert.ok(Math.abs(c[0] + c[c.length - 1]) < 1e-6); assert.ok(Math.abs(c[(c.length - 1) / 2]) < 1e-6);
});

test('noise gate opens on loud sound, holds, then closes', () => {
  let st = { open: false, sinceLoudSec: 99 };
  const step = (levelDb) => (st = gateStep({ levelDb, thresholdDb: -50, holdSec: 0.1, sinceLoudSec: st.sinceLoudSec, dtSec: 0.025 }));
  assert.equal(step(-20).open, true);
  assert.equal(step(-80).open, true); assert.equal(step(-80).open, true); // still holding
  for (let i = 0; i < 6; i++) step(-80);
  assert.equal(st.open, false);
});

test('flanger feedback is capped so it can never run away into a loud ring', () => {
  assert.ok(stageParams('flanger', { delayMs: 3, feedbackPct: 90, rateHz: 0.3, depthMs: 2 }).feedback <= 0.7);
});
