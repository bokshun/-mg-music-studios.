// Sound for the simple Create room. Every sound is made by the browser itself (no sample files to
// download), and everything stays on the device. The rules live in beatMath.js.
import { STEPS, stepSeconds, eventsAt, loopSeconds, echoSeconds, echoSendGain, reverbSendGain } from './beatMath.js';
import { dbToGain } from './fxMath.js';
import { makeMasterChain } from './masterChain.js';

function noiseBuffer(ctx) {
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 22222; // fixed seed so every render of a beat is identical
  for (let i = 0; i < len; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = (seed / 4294967296) * 2 - 1; }
  return buf;
}

function env(gain, t, peak, attack, decay) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// One sound at time `t`, into `out`. `noise` is a shared noise buffer for this context.
export function playVoice(ctx, out, noise, kind, t, freq = 110) {
  if (kind === 'kick') {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    env(g, t, 1, 0.003, 0.38);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.45);
  } else if (kind === 'snare') {
    const n = ctx.createBufferSource(); n.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
    const g = ctx.createGain(); env(g, t, 0.7, 0.002, 0.17);
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.25);
    const o = ctx.createOscillator(); const og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    env(og, t, 0.5, 0.002, 0.1);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.15);
  } else if (kind === 'hat') {
    const n = ctx.createBufferSource(); n.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
    const g = ctx.createGain(); env(g, t, 0.35, 0.001, 0.05);
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.08);
  } else if (kind === 'clap') {
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.012;
      const n = ctx.createBufferSource(); n.buffer = noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2;
      const g = ctx.createGain(); env(g, tt, 0.5, 0.001, i === 2 ? 0.14 : 0.02);
      n.connect(f); f.connect(g); g.connect(out); n.start(tt); n.stop(tt + 0.2);
    }
  } else if (kind === 'bass') {
    const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(160, t + 0.25);
    env(g, t, 0.75, 0.005, 0.3);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
  } else if (kind === 'kick808') {
    // A long, deep 808-style kick: a sine that drops fast then rings low.
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.6);
    env(g, t, 1, 0.004, 0.7);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.8);
  } else if (kind === 'bass808') {
    // 808 bass: a clean sine with a little push at the start and a long tail. A soft clip adds upper
    // harmonics so it can be heard on phone speakers as well as big ones.
    const o = ctx.createOscillator(); const g = ctx.createGain(); const sh = ctx.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < curve.length; i++) { const x = (i / 128) - 1; curve[i] = Math.tanh(2.2 * x); }
    sh.curve = curve;
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
    env(g, t, 0.8, 0.004, 0.9);
    o.connect(sh); sh.connect(g); g.connect(out); o.start(t); o.stop(t + 1.0);
  } else if (kind === 'upright') {
    const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = 900;
    env(g, t, 0.9, 0.006, 0.35);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.45);
  } else if (kind === 'pluck') {
    // Ukulele or guitar-like pluck: a bright start that quickly mellows.
    for (const mult of [1, 2]) {
      const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
      o.type = mult === 1 ? 'triangle' : 'sine'; o.frequency.value = freq * mult;
      f.type = 'lowpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.18);
      env(g, t, mult === 1 ? 0.4 : 0.15, 0.002, 0.3);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
    }
  } else if (kind === 'bell') {
    for (const [mult, peak] of [[1, 0.25], [2.76, 0.12], [5.4, 0.06]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      env(g, t, peak, 0.002, 0.9);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.0);
    }
  } else if (kind === 'pad') {
    for (const detune of [-9, 0, 9]) {
      const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = detune;
      f.type = 'lowpass'; f.frequency.value = 1400;
      env(g, t, 0.09, 0.12, 0.7);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.9);
    }
  } else if (kind === 'congaLow' || kind === 'congaHigh') {
    // Hand drums: a short pitch drop with a tiny slap at the start.
    const hi = kind === 'congaHigh';
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(hi ? 340 : 230, t);
    o.frequency.exponentialRampToValueAtTime(hi ? 270 : 175, t + 0.05);
    env(g, t, 0.9, 0.002, hi ? 0.16 : 0.24);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35);
    const n = ctx.createBufferSource(); n.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hi ? 2200 : 1400; f.Q.value = 1;
    const ng = ctx.createGain(); env(ng, t, 0.25, 0.001, 0.025);
    n.connect(f); f.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.06);
  } else if (kind === 'shaker') {
    const n = ctx.createBufferSource(); n.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 6200; f.Q.value = 0.7;
    const g = ctx.createGain(); env(g, t, 0.32, 0.012, 0.07);
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.14);
  } else if (kind === 'cowbell') {
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 1.4;
    const g = ctx.createGain(); env(g, t, 0.3, 0.002, 0.2);
    f.connect(g); g.connect(out);
    for (const hz of [560, 845]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + 0.26); }
  } else if (kind === 'rim') {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = 1700;
    env(g, t, 0.35, 0.001, 0.03);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.06);
    const n = ctx.createBufferSource(); n.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const ng = ctx.createGain(); env(ng, t, 0.3, 0.001, 0.04);
    n.connect(f); f.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.08);
  } else if (kind === 'sub') {
    // A plain, clean low sine for bass lines that should stay out of the way.
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    env(g, t, 0.95, 0.01, 0.32);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.45);
  } else if (kind === 'synthbass') {
    const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(1300, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.18);
    env(g, t, 0.55, 0.004, 0.26);
    f.connect(g); g.connect(out);
    const a = ctx.createOscillator(); a.type = 'sawtooth'; a.frequency.value = freq; a.connect(f); a.start(t); a.stop(t + 0.4);
    const b = ctx.createOscillator(); const bg = ctx.createGain(); b.type = 'sine'; b.frequency.value = freq; bg.gain.value = 0.7;
    b.connect(bg); bg.connect(g); b.start(t); b.stop(t + 0.4);
  } else if (kind === 'piano') {
    for (const [mult, peak, decay] of [[1, 0.4, 0.7], [2, 0.15, 0.4], [3, 0.075, 0.25], [4, 0.03, 0.15]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      env(g, t, peak, 0.003, decay);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.1);
    }
  } else if (kind === 'epiano') {
    // Electric-piano: a warm sine with a quick bell-like tine at the start.
    for (const [mult, peak, decay] of [[1, 0.4, 0.6], [2, 0.12, 0.3], [7, 0.06, 0.07]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      env(g, t, peak, 0.002, decay);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.1);
    }
  } else if (kind === 'organ') {
    for (const [mult, peak] of [[1, 0.22], [2, 0.15], [3, 0.08], [4, 0.04]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      env(g, t, peak, 0.012, 0.34);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.5);
    }
  } else if (kind === 'marimba') {
    for (const [mult, peak, decay] of [[1, 0.5, 0.38], [4, 0.16, 0.08]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      env(g, t, peak, 0.002, decay);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.1);
    }
  } else if (kind === 'steel') {
    // Steel drum: a round note with an octave and a fifth above it, ringing a little.
    for (const [mult, peak, decay, detune] of [[1, 0.4, 0.55, 0], [2, 0.22, 0.4, 5], [3, 0.11, 0.3, -4]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult; o.detune.value = detune;
      env(g, t, peak, 0.004, decay);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.1);
    }
  } else if (kind === 'strings') {
    for (const detune of [-12, 0, 12]) {
      const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = detune;
      f.type = 'lowpass'; f.frequency.value = 2600;
      env(g, t, 0.15, 0.18, 0.55);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.85);
    }
  } else if (kind === 'synth') {
    const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(1100, t + 0.22);
    env(g, t, 0.22, 0.004, 0.26);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35);
  } else if (kind === 'scratch') {
    // DJ scratch: the record is pushed forward and pulled back, so the pitch swoops up then down while a
    // sharp filter opens and closes. The note picks how high the swoop starts.
    const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.06); f.frequency.exponentialRampToValueAtTime(500, t + 0.14);
    env(g, t, 0.6, 0.004, 0.15);
    f.connect(g); g.connect(out);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq * 0.6, t);
    o.frequency.exponentialRampToValueAtTime(freq * 2.4, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.14);
    o.connect(f); o.start(t); o.stop(t + 0.22);
    const n = ctx.createBufferSource(); n.buffer = noise;
    const ng = ctx.createGain(); env(ng, t, 0.12, 0.004, 0.12);
    n.connect(f); n.start(t); n.stop(t + 0.2);
  } else if (kind === 'keys') {
    for (const detune of [-6, 6]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = freq; o.detune.value = detune;
      env(g, t, 0.22, 0.005, 0.45);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.55);
    }
  }
}


// Echo and reverb. The sound goes through `input`; `setEcho` / `setReverb` (0 to 1) set how much of each is mixed in,
// and `setTempo` keeps the echo in time with the beat (a dotted eighth note, the classic "bouncing" echo).
function reverbImpulse(ctx, seconds = 1.8) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 7777; // fixed seed so every render sounds the same
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = ((seed / 4294967296) * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
  }
  return buf;
}

export function makeFx(ctx, dest) {
  const input = ctx.createGain();
  input.connect(dest); // the dry sound
  const delay = ctx.createDelay(2);
  const feedback = ctx.createGain(); feedback.gain.value = 0.4;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3200; // each repeat gets a bit darker
  const echoSend = ctx.createGain(); echoSend.gain.value = 0;
  input.connect(echoSend); echoSend.connect(delay); delay.connect(tone); tone.connect(feedback); feedback.connect(delay); tone.connect(dest);
  const verb = ctx.createConvolver(); verb.buffer = reverbImpulse(ctx);
  const verbSend = ctx.createGain(); verbSend.gain.value = 0;
  input.connect(verbSend); verbSend.connect(verb); verb.connect(dest);
  const set = (param, v, when) => { if (when === undefined) param.value = v; else param.setTargetAtTime(v, ctx.currentTime, 0.02); };
  return {
    input,
    setEcho(v, live) { set(echoSend.gain, echoSendGain(v), live ? 1 : undefined); },
    setReverb(v, live) { set(verbSend.gain, reverbSendGain(v), live ? 1 : undefined); },
    setTempo(bpm, live) { set(delay.delayTime, echoSeconds(bpm), live ? 1 : undefined); },
  };
}

export class BeatEngine {
  static isSupported() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  constructor() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.noise = noiseBuffer(this.ctx);
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.4;
    this.chain = makeMasterChain(this.ctx, this.ctx.destination);
    this.chain.apply({});
    this.fx = makeFx(this.ctx, this.chain.input);
    this.masterKey = '';
    this.master.connect(this.fx.input);
    this.fxNow = { echo: 0, reverb: 0, bpm: 0 };
    this.trackGain = {};
    for (const id of ['drums', 'bass', 'keys']) {
      const g = this.ctx.createGain(); g.connect(this.master); this.trackGain[id] = g;
    }
    this.timer = null;
    this.playing = false;
    this.onStep = null;
  }

  // Echo and reverb amounts (0 to 1). Cheap to call on every tick: it only acts when something changed.
  setFx(echo, reverb, bpm) {
    const n = this.fxNow;
    if (echo !== n.echo) { this.fx.setEcho(echo, true); n.echo = echo; }
    if (reverb !== n.reverb) { this.fx.setReverb(reverb, true); n.reverb = reverb; }
    if (bpm !== n.bpm) { this.fx.setTempo(bpm, true); n.bpm = bpm; }
  }

  // Tone controls and compressor (see masterMath.js). Only acts when something changed.
  setMaster(settings) {
    const key = JSON.stringify(settings);
    if (key === this.masterKey) return;
    this.masterKey = key; this.chain.apply(settings, true);
  }

  setVolume(track, db) {
    const g = this.trackGain[track];
    if (g) g.gain.setTargetAtTime(dbToGain(db), this.ctx.currentTime, 0.01);
  }

  // `voice` (optional) plays a different sound on the same part, e.g. preview('keys', 0, 220, 'steel').
  async preview(kind, keyIndex = 0, freq = 110, voice) {
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const out = kind === 'bass' ? this.trackGain.bass : kind === 'keys' ? this.trackGain.keys : this.trackGain.drums;
    playVoice(this.ctx, out, this.noise, voice || kind, this.ctx.currentTime + 0.02, freq);
  }

  // getState(step) is read on every tick (it is told which step is about to sound), so changes to the beat, tempo or mutes are heard on the next step.
  async start(getState) {
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.stop();
    this.playing = true;
    let step = 0;
    let next = this.ctx.currentTime + 0.06;
    const tick = () => {
      while (next < this.ctx.currentTime + 0.12) {
        const { beat, bpm, keyIndex, mutes, echo = 0, reverb = 0, master } = getState(step);
        this.setFx(echo, reverb, bpm);
        if (master) this.setMaster(master);
        for (const ev of eventsAt(beat, step, { keyIndex, mutes })) {
          const out = ev.kind === 'bass' ? this.trackGain.bass : ev.kind === 'keys' ? this.trackGain.keys : this.trackGain.drums;
          playVoice(this.ctx, out, this.noise, ev.voice || ev.kind, next, ev.freq);
        }
        const shown = step; const delay = Math.max(0, (next - this.ctx.currentTime) * 1000);
        setTimeout(() => { if (this.playing) this.onStep?.(shown); }, delay);
        next += stepSeconds(bpm);
        step = (step + 1) % STEPS;
      }
    };
    tick();
    this.timer = setInterval(tick, 25);
  }

  stop() {
    this.playing = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.onStep?.(-1);
  }

  async close() {
    this.stop();
    try { await this.ctx.close(); } catch { /* already closed */ }
  }
}

// Render the loop to audio without playing it (used for "Save as WAV"). Returns { channels, sampleRate }.
export async function renderLoop({ beat, bpm, keyIndex, mutes, volumes, bars = 4, sampleRate = 44100, echo = 0, reverb = 0, master }) {
  const tail = echo > 0 || reverb > 0 ? 4 : 1; // extra seconds so the last sound, its echoes and its reverb can ring out
  const secs = loopSeconds(bpm, bars) + tail;
  const off = new OfflineAudioContext(2, Math.ceil(secs * sampleRate), sampleRate);
  const noise = noiseBuffer(off);
  const chain = makeMasterChain(off, off.destination); chain.apply(master || {});
  const fx = makeFx(off, chain.input); fx.setEcho(echo); fx.setReverb(reverb); fx.setTempo(bpm);
  const bus = off.createGain(); bus.gain.value = 0.4; bus.connect(fx.input);
  const gains = {};
  for (const id of ['drums', 'bass', 'keys']) {
    const g = off.createGain(); g.gain.value = dbToGain(volumes?.[id] ?? 0); g.connect(bus); gains[id] = g;
  }
  const dt = stepSeconds(bpm);
  for (let s = 0; s < STEPS * bars; s++) {
    for (const ev of eventsAt(beat, s % STEPS, { keyIndex, mutes })) {
      const out = ev.kind === 'bass' ? gains.bass : ev.kind === 'keys' ? gains.keys : gains.drums;
      playVoice(off, out, noise, ev.voice || ev.kind, 0.02 + s * dt, ev.freq);
    }
  }
  const buf = await off.startRendering();
  return { channels: [buf.getChannelData(0), buf.getChannelData(1)], sampleRate };
}
