import { MODEL_ID, toMono16k, chunksToLines } from './wordsText.js';

export class ReadCancelled extends Error {
  constructor() { super('Stopped'); this.name = 'ReadCancelled'; }
}

// audioBuffer-like { channels: Float32Array[], rate } in -> lines of words out. Runs on this device;
// the model (about 80 MB) downloads the first time and the browser keeps it for next time.
export async function readWords(input, { language = '', onStatus = () => {}, onDownload = () => {}, isCancelled = () => false } = {}) {
  onStatus('Preparing the song…');
  const audio = toMono16k(input.channels, input.rate);
  if (isCancelled()) throw new ReadCancelled();

  onStatus('Loading the AI tools…');
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;
  env.useBrowserCache = true;

  onStatus('Getting the speech model (the first time only)…');
  const files = {};
  const transcriber = await pipeline('automatic-speech-recognition', MODEL_ID, {
    dtype: 'q8',
    progress_callback: (p) => {
      if (isCancelled()) return;
      if (p?.status === 'progress' && p.file) {
        files[p.file] = { loaded: p.loaded ?? 0, total: p.total ?? 0 };
        const all = Object.values(files);
        onDownload(all.reduce((a, b) => a + b.loaded, 0), all.reduce((a, b) => a + b.total, 0));
      }
    },
  });
  if (isCancelled()) throw new ReadCancelled();

  onStatus('Listening for the words…');
  const out = await transcriber(audio, {
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
    task: 'transcribe',
    ...(language ? { language } : {}),
  });
  if (isCancelled()) throw new ReadCancelled();
  const lines = chunksToLines(out?.chunks?.length ? out.chunks : [{ text: out?.text ?? '' }]);
  return lines.join('\n');
}
