// Sing Coach: get a recorded take ready for the Mixing Room (44.1 kHz stereo, trimmed so it lines up with the music).
import { encodeWav } from './fxMath.js';

export async function toStereo44k(buffer, dropSeconds = 0) {
  const drop = Math.min(Math.max(0, dropSeconds), Math.max(0, buffer.duration - 0.05));
  const len = Math.max(1, Math.ceil((buffer.duration - drop) * 44100));
  const off = new OfflineAudioContext(2, len, 44100);
  const src = off.createBufferSource(); src.buffer = buffer; src.connect(off.destination); src.start(0, drop);
  const out = await off.startRendering();
  return { left: out.getChannelData(0).slice(), right: out.getChannelData(1).slice() };
}

export const stereoWavBlob = ({ left, right }) => new Blob([encodeWav([left, right], 44100)], { type: 'audio/wav' });
