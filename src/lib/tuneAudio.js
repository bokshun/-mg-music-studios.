// Browser-side glue for pitch correction: decode a recorded blob to mono samples, and encode corrected samples as a WAV blob.
import { encodeWav } from './fxMath.js';

export async function decodeBlobMono(blob, AudioContextCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext) {
  const ctx = new AudioContextCtor();
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const data = audio.getChannelData(c);
      for (let i = 0; i < mono.length; i++) mono[i] += data[i] / audio.numberOfChannels;
    }
    return { samples: mono, sampleRate: audio.sampleRate };
  } finally {
    await ctx.close();
  }
}

export function samplesToWavBlob(samples, sampleRate) {
  return new Blob([encodeWav([samples], sampleRate)], { type: 'audio/wav' });
}
