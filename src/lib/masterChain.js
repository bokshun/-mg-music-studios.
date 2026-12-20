// The mastering chain: bass / middle / treble tone controls, a compressor with make-up gain, and a safety limiter.
// Built the same way for live sound and for offline rendering, so what you hear is what you save.
import { compParams, normalizeMaster } from './masterMath.js';

export function makeMasterChain(ctx, dest) {
  const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120;
  const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1200; mid.Q.value = 0.8;
  const high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 6500;
  const comp = ctx.createDynamicsCompressor();
  const makeup = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor(); // only catches peaks near full scale
  limiter.threshold.value = -1.5; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.08;
  // Last line of defence: a soft clipper that leaves everything below 0.8 untouched and rounds off anything above, so the output never passes 0.98.
  const safe = ctx.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 1024) - 1; const a = Math.abs(x);
    curve[i] = a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
  }
  safe.curve = curve; safe.oversample = '2x';
  low.connect(mid); mid.connect(high); high.connect(comp); comp.connect(makeup); makeup.connect(limiter); limiter.connect(safe); safe.connect(dest);
  const put = (param, v, live) => { if (live) param.setTargetAtTime(v, ctx.currentTime, 0.02); else param.value = v; };
  return {
    input: low,
    apply(settings, live = false) {
      const s = normalizeMaster(settings); const c = compParams(s.comp);
      put(low.gain, s.lowDb, live); put(mid.gain, s.midDb, live); put(high.gain, s.highDb, live);
      put(comp.threshold, c.threshold, live); put(comp.ratio, c.ratio, live); put(comp.knee, c.knee, live);
      put(comp.attack, c.attack, live); put(comp.release, c.release, live);
      put(makeup.gain, Math.pow(10, c.makeupDb / 20), live);
    },
  };
}
