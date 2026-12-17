// The audio side of the Vocal Room "More effects" rack (standard Web Audio only, no libraries).
// Each effect sits in a stage with a bypass path, so a switched-off effect is a plain wire and the sound is untouched.
import { RACK_ORDER, normalizeRack, stageParams, distortionCurve, gateStep } from './vocalRack.js';

const SMOOTH = 0.03;

export function makeVocalRack(ctx) {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const stages = {};
  const timers = [];
  let prev = input;

  // A stage: in -> bypass -> out (on when the effect is off) and in -> process -> procGain -> out (on when it is on).
  function stage(name, build) {
    const inn = ctx.createGain(); const out = ctx.createGain();
    const bypass = ctx.createGain(); const proc = ctx.createGain(); proc.gain.value = 0;
    inn.connect(bypass); bypass.connect(out);
    const api = build(inn, proc) || {};
    proc.connect(out);
    prev.connect(inn); prev = out;
    stages[name] = { bypass, proc, ...api };
  }
  const lfo = (target, hz) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz;
    const g = ctx.createGain(); o.connect(g); g.connect(target); o.start();
    return { o, g };
  };

  stage('gate', (inn, proc) => {
    const gate = ctx.createGain(); gate.gain.value = 1;
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    inn.connect(an); inn.connect(gate); gate.connect(proc);
    const buf = new Float32Array(an.fftSize);
    let state = { open: true, sinceLoudSec: 0 }; let cfg = { thresholdDb: -50, holdSec: 0.12 };
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const levelDb = 10 * Math.log10(sum / buf.length + 1e-12);
      state = gateStep({ levelDb, thresholdDb: cfg.thresholdDb, holdSec: cfg.holdSec, sinceLoudSec: state.sinceLoudSec, dtSec: 0.025 });
      gate.gain.setTargetAtTime(state.open ? 1 : 0, ctx.currentTime, state.open ? 0.005 : 0.06);
    };
    let timer = null;
    return {
      set(p) { cfg = p; },
      run(on) { if (on && !timer) { timer = setInterval(tick, 25); timers.push(timer); } else if (!on && timer) { clearInterval(timer); timer = null; gate.gain.value = 1; } },
    };
  });

  stage('distortion', (inn, proc) => {
    const dry = ctx.createGain(); const wet = ctx.createGain(); const shaper = ctx.createWaveShaper(); shaper.oversample = '2x';
    inn.connect(dry); dry.connect(proc); inn.connect(shaper); shaper.connect(wet); wet.connect(proc);
    return { set(p) { shaper.curve = distortionCurve(p.k); wet.gain.setTargetAtTime(p.wet * 0.6, ctx.currentTime, SMOOTH); dry.gain.setTargetAtTime(1 - p.wet, ctx.currentTime, SMOOTH); } };
  });

  stage('chorus', (inn, proc) => {
    const dry = ctx.createGain(); const delay = ctx.createDelay(0.2); const wet = ctx.createGain();
    inn.connect(dry); dry.connect(proc); inn.connect(delay); delay.connect(wet); wet.connect(proc);
    const l = lfo(delay.delayTime, 0.5);
    return { set(p) { const t = ctx.currentTime; delay.delayTime.setTargetAtTime(p.baseDelay, t, SMOOTH); wet.gain.setTargetAtTime(p.wet / (1 + p.wet), t, SMOOTH); dry.gain.setTargetAtTime(1 / (1 + p.wet), t, SMOOTH); l.o.frequency.setTargetAtTime(p.lfoHz, t, SMOOTH); l.g.gain.setTargetAtTime(p.lfoDepth, t, SMOOTH); } };
  });

  stage('flanger', (inn, proc) => {
    const dry = ctx.createGain(); const delay = ctx.createDelay(0.05); const fb = ctx.createGain(); const wet = ctx.createGain();
    dry.gain.value = 0.5; wet.gain.value = 0.4;
    inn.connect(dry); dry.connect(proc); inn.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(proc);
    const l = lfo(delay.delayTime, 0.3);
    return { set(p) { const t = ctx.currentTime; delay.delayTime.setTargetAtTime(p.baseDelay, t, SMOOTH); fb.gain.setTargetAtTime(p.feedback, t, SMOOTH); wet.gain.setTargetAtTime(0.5 * (1 - 0.5 * p.feedback), t, SMOOTH); l.o.frequency.setTargetAtTime(p.lfoHz, t, SMOOTH); l.g.gain.setTargetAtTime(p.lfoDepth, t, SMOOTH); } };
  });

  stage('vibrato', (inn, proc) => {
    const delay = ctx.createDelay(0.05); inn.connect(delay); delay.connect(proc);
    const l = lfo(delay.delayTime, 5);
    return { set(p) { const t = ctx.currentTime; delay.delayTime.setTargetAtTime(p.baseDelay, t, SMOOTH); l.o.frequency.setTargetAtTime(p.lfoHz, t, SMOOTH); l.g.gain.setTargetAtTime(p.lfoDepth, t, SMOOTH); } };
  });

  stage('tremolo', (inn, proc) => {
    const g = ctx.createGain(); g.gain.value = 0.75; inn.connect(g); g.connect(proc);
    const l = lfo(g.gain, 5);
    return { set(p) { const t = ctx.currentTime; g.gain.setTargetAtTime(p.base, t, SMOOTH); l.o.frequency.setTargetAtTime(p.lfoHz, t, SMOOTH); l.g.gain.setTargetAtTime(p.lfoDepth, t, SMOOTH); } };
  });

  stage('longEcho', (inn, proc) => {
    const dry = ctx.createGain(); const send = ctx.createGain(); const delay = ctx.createDelay(3.2); const fb = ctx.createGain();
    inn.connect(dry); dry.connect(proc); inn.connect(send); send.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(proc);
    return { set(p) { const t = ctx.currentTime; delay.delayTime.setTargetAtTime(p.time, t, SMOOTH); fb.gain.setTargetAtTime(p.feedback, t, SMOOTH); send.gain.setTargetAtTime(p.mix, t, SMOOTH); } };
  });

  prev.connect(output);

  return {
    input, output,
    apply(config) {
      const rack = normalizeRack(config); const t = ctx.currentTime;
      for (const name of RACK_ORDER) {
        const s = stages[name]; const e = rack[name];
        s.bypass.gain.setTargetAtTime(e.on ? 0 : 1, t, SMOOTH);
        s.proc.gain.setTargetAtTime(e.on ? 1 : 0, t, SMOOTH);
        s.set?.(stageParams(name, e));
        s.run?.(e.on);
      }
    },
    dispose() { timers.forEach(clearInterval); },
  };
}
