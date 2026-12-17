// Voice Changer: turns a list of effect blocks into Web Audio nodes.
// The same code runs live (AudioContext) and offline (OfflineAudioContext), so what you hear is what you save.
import { blockParams, distortionCurve, tailSeconds, PITCH_WINDOW } from './voiceMath.js';
import { makeImpulseResponse } from './fxMath.js';

const mix = (ctx, input, dryGain, wetNode, wetGain, out) => {
  const dry = ctx.createGain(); dry.gain.value = dryGain;
  const wet = ctx.createGain(); wet.gain.value = wetGain;
  input.connect(dry); dry.connect(out);
  wetNode.connect(wet); wet.connect(out);
  return [dry, wet];
};

function loopSource(ctx, values, seconds, startAt, offset = 0) {
  const len = Math.max(2, Math.round(seconds * ctx.sampleRate));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = values(i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  src.start(startAt, offset % seconds);
  return src;
}

function osc(ctx, type, freq, startAt) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.start(startAt); return o;
}

// Each builder returns { input, output, stop }. "stop" ends the oscillators and loops it started.
const BUILDERS = {
  amplify(ctx, p) { const g = ctx.createGain(); g.gain.value = p.gain; return { input: g, output: g, nodes: [g] }; },

  eq3(ctx, p) {
    const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 100; lo.gain.value = p.low;
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 900; mid.Q.value = 0.8; mid.gain.value = p.mid;
    const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 2500; hi.gain.value = p.high;
    lo.connect(mid); mid.connect(hi);
    return { input: lo, output: hi, nodes: [lo, mid, hi] };
  },

  reverb(ctx, p) {
    const input = ctx.createGain(); const output = ctx.createGain();
    const conv = ctx.createConvolver();
    const [l, r] = makeImpulseResponse(ctx.sampleRate, p.seconds);
    const buf = ctx.createBuffer(2, l.length, ctx.sampleRate);
    buf.copyToChannel(l, 0); buf.copyToChannel(r, 1);
    conv.buffer = buf;
    input.connect(conv);
    mix(ctx, input, 1 - 0.5 * p.wet, conv, p.wet * 1.4, output);
    return { input, output, nodes: [input, output, conv] };
  },

  echo(ctx, p) {
    const input = ctx.createGain(); const output = ctx.createGain();
    const delay = ctx.createDelay(2.5); delay.delayTime.value = p.time;
    const fb = ctx.createGain(); fb.gain.value = Math.min(0.8, p.feedback);
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4500;
    input.connect(delay); delay.connect(tone); tone.connect(fb); fb.connect(delay);
    mix(ctx, input, 1, tone, p.wet * 0.9, output);
    return { input, output, nodes: [input, output, delay, fb, tone] };
  },

  // Two delay taps that slide along a ramp, cross-faded so the joins are silent. This is how a pitch shifter works with plain Web Audio nodes.
  pitch(ctx, p, t0) {
    const input = ctx.createGain(); const output = ctx.createGain();
    if (p.bypass) { input.connect(output); return { input, output, nodes: [input, output] }; }
    const w = p.window;
    const sources = []; const nodes = [input, output];
    for (const half of [0, 0.5]) {
      const delay = ctx.createDelay(1); delay.delayTime.value = p.base;
      const rampGain = ctx.createGain(); rampGain.gain.value = p.gain;
      const ramp = loopSource(ctx, (x) => x, w, t0, half * w);
      ramp.connect(rampGain); rampGain.connect(delay.delayTime);
      const fade = ctx.createGain(); fade.gain.value = 0;
      const fadeSrc = loopSource(ctx, (x) => Math.pow(Math.sin(Math.PI * x), 2), w, t0, half * w);
      fadeSrc.connect(fade.gain);
      input.connect(delay); delay.connect(fade); fade.connect(output);
      sources.push(ramp, fadeSrc); nodes.push(delay, rampGain, fade);
    }
    return { input, output, nodes, sources };
  },

  robot(ctx, p, t0) {
    const input = ctx.createGain(); const output = ctx.createGain();
    const ring = ctx.createGain(); ring.gain.value = 0;
    const o = osc(ctx, 'sine', p.freq, t0);
    o.connect(ring.gain);
    input.connect(ring);
    mix(ctx, input, 1 - 0.6 * p.wet, ring, p.wet * 1.5, output);
    return { input, output, nodes: [input, output, ring], sources: [o] };
  },

  distortion(ctx, p) {
    const input = ctx.createGain(); const output = ctx.createGain();
    const shaper = ctx.createWaveShaper(); shaper.curve = distortionCurve(p.k); shaper.oversample = '2x';
    const pre = ctx.createGain(); pre.gain.value = 1.5;
    input.connect(pre); pre.connect(shaper);
    mix(ctx, input, 1 - 0.6 * p.wet, shaper, p.wet * 0.8, output);
    return { input, output, nodes: [input, output, shaper, pre] };
  },

  radio(ctx, p) {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = p.low; hp.Q.value = 0.9;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = p.high; lp.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.value = 1.6;
    hp.connect(lp); lp.connect(g);
    return { input: hp, output: g, nodes: [hp, lp, g] };
  },

  tremolo(ctx, p, t0) {
    const g = ctx.createGain(); g.gain.value = 1 - p.depth / 2;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = p.depth / 2;
    const o = osc(ctx, 'sine', p.freq, t0);
    o.connect(lfoGain); lfoGain.connect(g.gain);
    return { input: g, output: g, nodes: [g, lfoGain], sources: [o] };
  },

  chorus(ctx, p, t0) {
    const input = ctx.createGain(); const output = ctx.createGain();
    const delay = ctx.createDelay(0.5); delay.delayTime.value = p.base;
    const o = osc(ctx, 'sine', p.lfoHz, t0);
    const depth = ctx.createGain(); depth.gain.value = p.lfoDepth;
    o.connect(depth); depth.connect(delay.delayTime);
    input.connect(delay);
    mix(ctx, input, 1 / (1 + p.wet), delay, p.wet / (1 + p.wet), output);
    return { input, output, nodes: [input, output, delay, depth], sources: [o] };
  },
};

// buildVoiceChain: connects the blocks one after the other, then a limiter so nothing can clip.
export function buildVoiceChain(ctx, blocks, startAt = 0) {
  const input = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 12;
  limiter.attack.value = 0.003; limiter.release.value = 0.1;
  const output = ctx.createGain(); output.gain.value = 1;
  const built = [];
  let tail = input;
  for (const b of blocks) {
    const make = BUILDERS[b.type];
    if (!make) continue;
    const made = make(ctx, blockParams(b), startAt);
    tail.connect(made.input); tail = made.output; built.push(made);
  }
  tail.connect(limiter); limiter.connect(output);
  return {
    input, output,
    dispose() {
      for (const m of built) {
        for (const s of m.sources || []) { try { s.stop(); } catch { /* already stopped */ } try { s.disconnect(); } catch { /* ignore */ } }
        for (const n of m.nodes || []) { try { n.disconnect(); } catch { /* ignore */ } }
      }
      try { input.disconnect(); limiter.disconnect(); output.disconnect(); } catch { /* ignore */ }
    },
  };
}

// renderVoice: run an AudioBuffer through a voice and return the result (with room for reverb and echo tails).
export async function renderVoice(buffer, blocks) {
  const tail = tailSeconds(blocks);
  const sr = buffer.sampleRate;
  const len = buffer.length + Math.ceil(tail * sr);
  const ctx = new OfflineAudioContext(buffer.numberOfChannels > 1 ? 2 : 1, len, sr);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const chain = buildVoiceChain(ctx, blocks, 0);
  src.connect(chain.input); chain.output.connect(ctx.destination);
  src.start(0);
  return ctx.startRendering();
}

export { PITCH_WINDOW };
