// Voice Changer engine: microphone in, live voice preview out, plus a raw capture that is processed afterwards
// with renderVoice, so a saved take sounds exactly like Listen. Standard browser APIs only.
import { buildVoiceChain, renderVoice } from './voiceChain.js';
import { encodeWav, pickRecorderMime } from './fxMath.js';

export const SAMPLE_MAX_SECONDS = 20;
export const TAKE_MAX_SECONDS = 180;

export async function decodeToBuffer(blobOrFile, AudioContextCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext) {
  const ctx = new AudioContextCtor();
  try { return await ctx.decodeAudioData(await blobOrFile.arrayBuffer()); } finally { await ctx.close(); }
}

// An AudioBuffer as a WAV file plus its left and right samples (what the Mixing Room expects).
export function bufferToWav(buffer) {
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const channels = buffer.numberOfChannels > 1 ? [left, right] : [left];
  return { blob: new Blob([encodeWav(channels, buffer.sampleRate)], { type: 'audio/wav' }), left: Float32Array.from(left), right: Float32Array.from(right), sampleRate: buffer.sampleRate };
}

export async function applyVoice(buffer, blocks) {
  return blocks.length ? renderVoice(buffer, blocks) : buffer;
}

export class VoiceEngine {
  constructor({ AudioContextCtor, mediaDevices, MediaRecorderCtor } = {}) {
    this.AudioContextCtor = AudioContextCtor ?? globalThis.AudioContext ?? globalThis.webkitAudioContext;
    this.mediaDevices = mediaDevices ?? globalThis.navigator?.mediaDevices;
    this.MediaRecorderCtor = MediaRecorderCtor ?? globalThis.MediaRecorder;
    this.ctx = null; this.stream = null; this.nodes = null; this.chain = null; this.blocks = []; this.rec = null;
  }

  static isSupported() {
    return Boolean((globalThis.AudioContext || globalThis.webkitAudioContext) && globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder);
  }

  get on() { return !!this.ctx; }

  async start() {
    if (this.ctx) return;
    if (!this.AudioContextCtor || !this.mediaDevices?.getUserMedia) throw new Error('This browser cannot capture audio. Try a current Chrome, Edge, Firefox or Safari.');
    this.stream = await this.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    const ctx = new this.AudioContextCtor({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') await ctx.resume();
    this.ctx = ctx;
    const n = {};
    n.source = ctx.createMediaStreamSource(this.stream);
    n.analyser = ctx.createAnalyser(); n.analyser.fftSize = 1024;
    n.rawDest = ctx.createMediaStreamDestination();
    n.monitor = ctx.createGain(); n.monitor.gain.value = 0; // live preview is for headphones: off until asked
    n.source.connect(n.analyser); n.source.connect(n.rawDest);
    this.nodes = n; this._meter = new Float32Array(n.analyser.fftSize);
    this._connectChain();
    n.monitor.connect(ctx.destination);
  }

  _connectChain() {
    const n = this.nodes; if (!n) return;
    this.chain?.dispose();
    this.chain = buildVoiceChain(this.ctx, this.blocks, this.ctx.currentTime + 0.01);
    n.source.connect(this.chain.input);
    this.chain.output.connect(n.monitor);
  }

  setVoice(blocks) { this.blocks = blocks; if (this.ctx) this._connectChain(); }
  setPreview(on) { if (this.nodes) this.nodes.monitor.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02); }

  level() { // 0..1 for the meter
    if (!this.nodes) return 0;
    this.nodes.analyser.getFloatTimeDomainData(this._meter);
    let p = 0; for (let i = 0; i < this._meter.length; i++) { const a = Math.abs(this._meter[i]); if (a > p) p = a; }
    return Math.min(1, p);
  }

  startCapture() {
    if (!this.nodes || this.rec) return;
    const Rec = this.MediaRecorderCtor;
    const mimeType = pickRecorderMime((m) => Rec.isTypeSupported?.(m));
    const recorder = new Rec(this.nodes.rawDest.stream, mimeType ? { mimeType } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    this.rec = { recorder, chunks, done: new Promise((res) => { recorder.onstop = () => res(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })); }) };
    recorder.start(250);
  }

  async stopCapture() {
    const r = this.rec; if (!r) return null;
    this.rec = null;
    if (r.recorder.state !== 'inactive') r.recorder.stop();
    return r.done;
  }

  async stop() {
    if (this.rec) await this.stopCapture();
    this.chain?.dispose(); this.chain = null;
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null;
    if (this.ctx) await this.ctx.close();
    this.ctx = null; this.nodes = null;
  }
}
