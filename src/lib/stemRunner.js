// Runs the Demucs AI in the visitor's own browser. Nothing is uploaded and no server is involved.
// The heavy libraries and the model are loaded only when Split is pressed, so the rest of the
// studio loads exactly as fast as before.
import { MODEL_RATE, toStereo, limitStem, sumStems } from './stemSplit.js';

export const MODEL_URL = 'https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx';
const CACHE_NAME = 'mg-demucs-model-v1';

export class SplitCancelled extends Error {
  constructor() { super('Splitting was cancelled.'); this.name = 'SplitCancelled'; }
}

export function hasWebGpu() {
  return typeof navigator !== 'undefined' && !!navigator.gpu;
}

// Bring the song to 44.1 kHz stereo, which is what the model expects.
export async function toModelInput(audioBuffer) {
  const frames = Math.ceil(audioBuffer.duration * MODEL_RATE);
  const off = new OfflineAudioContext(2, frames, MODEL_RATE);
  const src = off.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(off.destination);
  src.start();
  const out = await off.startRendering();
  const [left, right] = toStereo([out.getChannelData(0), out.getChannelData(1)]);
  return { left, right };
}

// Download the model once; the browser keeps it afterwards so the next visit starts quickly.
async function fetchModel(url, onDownload, isCancelled) {
  let cache = null;
  try { cache = typeof caches !== 'undefined' ? await caches.open(CACHE_NAME) : null; } catch { cache = null; }
  if (cache) {
    const hit = await cache.match(url);
    if (hit) { const buf = await hit.arrayBuffer(); onDownload(buf.byteLength, buf.byteLength, true); return buf; }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The AI model could not be downloaded (error ${res.status}).`);
  const keep = cache ? res.clone() : null;
  const total = Number(res.headers.get('Content-Length')) || 0;
  let buf;
  if (res.body && total) {
    const reader = res.body.getReader();
    const chunks = []; let loaded = 0;
    for (;;) {
      if (isCancelled()) { try { await reader.cancel(); } catch { /* ignore */ } throw new SplitCancelled(); }
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); loaded += value.length;
      onDownload(loaded, total, false);
    }
    const all = new Uint8Array(loaded); let o = 0;
    for (const c of chunks) { all.set(c, o); o += c.length; }
    buf = all.buffer;
  } else {
    buf = await res.arrayBuffer();
  }
  if (keep) { try { await cache.put(url, keep); } catch { /* storage full or blocked: fine, just re-download next time */ } }
  return buf;
}

// audioBuffer in -> { vocals, instrumental } out, each { left, right } at 44.1 kHz.
export async function separateSong(audioBuffer, { onStatus = () => {}, onDownload = () => {}, onProgress = () => {}, isCancelled = () => false } = {}) {
  onStatus('Preparing the song…');
  const { left, right } = await toModelInput(audioBuffer);
  if (isCancelled()) throw new SplitCancelled();

  onStatus('Loading the AI tools…');
  const [ort, { DemucsProcessor }] = await Promise.all([import('onnxruntime-web'), import('demucs-web')]);
  // The engine file ships with the site itself (same address), so there is no extra outside dependency.
  ort.env.wasm.numThreads = (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated)
    ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

  onStatus('Getting the AI model (the first time only)…');
  const model = await fetchModel(MODEL_URL, onDownload, isCancelled);
  if (isCancelled()) throw new SplitCancelled();

  const wantGpu = hasWebGpu();
  const processor = new DemucsProcessor({
    ort,
    sessionOptions: wantGpu ? {} : { executionProviders: ['wasm'] },
    onProgress: (info) => { if (isCancelled()) throw new SplitCancelled(); onProgress(info.progress); },
  });

  onStatus('Starting the AI…');
  try {
    await processor.loadModel(model.slice(0));
  } catch (err) {
    if (!wantGpu) throw err;
    // The graphics route can fail on some devices; try the slower route with the same download.
    processor.sessionOptions = { executionProviders: ['wasm'] };
    await processor.loadModel(model.slice(0));
  }

  onStatus('Separating voice from music…');
  const result = await processor.separate(left, right);
  const instrumental = sumStems([result.drums, result.bass, result.other]);
  const vocals = limitStem(result.vocals);
  return {
    vocals: { left: vocals.left, right: vocals.right },
    instrumental: { left: instrumental.left, right: instrumental.right },
    lowered: vocals.scaled || instrumental.scaled,
  };
}
