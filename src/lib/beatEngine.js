// Sound for the simple Create room. Every sound is made by the browser itself (no sample files to
// download), and everything stays on the device. The rules live in beatMath.js.
import { STEPS, stepSeconds, eventsAt, loopSeconds } from './beatMath.js';
import { dbToGain } from './fxMath.js';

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
  } else if (kind === 'keys') {
    for (const detune of [-6, 6]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = freq; o.detune.value = detune;
      env(g, t, 0.22, 0.005, 0.45);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.55);
    }
  }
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
    this.master.connect(this.ctx.destination);
    this.trackGain = {};
    for (const id of ['drums', 'bass', 'keys']) {
      const g = this.ctx.createGain(); g.connect(this.master); this.trackGain[id] = g;
    }
    this.timer = null;
    this.playing = false;
    this.onStep = null;
  }

  setVolume(track, db) {
    const g = this.trackGain[track];
    if (g) g.gain.setTargetAtTime(dbToGain(db), this.ctx.currentTime, 0.01);
  }

  async preview(kind, keyIndex = 0, freq = 110) {
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const out = kind === 'bass' ? this.trackGain.bass : kind === 'keys' ? this.trackGain.keys : this.trackGain.drums;
    playVoice(this.ctx, out, this.noise, kind, this.ctx.currentTime + 0.02, freq);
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
        const { beat, bpm, keyIndex, mutes } = getState(step);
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
export async function renderLoop({ beat, bpm, keyIndex, mutes, volumes, bars = 4, sampleRate = 44100 }) {
  const secs = loopSeconds(bpm, bars) + 1; // one extra second so the last sound can ring out
  const off = new OfflineAudioContext(2, Math.ceil(secs * sampleRate), sampleRate);
  const noise = noiseBuffer(off);
  const master = off.createGain(); master.gain.value = 0.4; master.connect(off.destination);
  const gains = {};
  for (const id of ['drums', 'bass', 'keys']) {
    const g = off.createGain(); g.gain.value = dbToGain(volumes?.[id] ?? 0); g.connect(master); gains[id] = g;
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
