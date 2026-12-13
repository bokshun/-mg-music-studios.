// Live pitch from the microphone analyser, using the same YIN detector as pitch correction.
// Works on one short frame at a time, so it is cheap enough to run about 20 times a second.

import { decimate, yinDetect } from './pitchMath.js';

// `buf` is a Float32Array of recent mic samples (the analyser's time-domain data). Returns Hz, or 0 if no clear pitch.
export function detectFrameHz(buf, sampleRate) {
  const factor = sampleRate >= 32000 ? 4 : 2;
  const x = decimate(buf, factor);
  const sr = sampleRate / factor;
  const windowLen = Math.floor(x.length / 2) - 4;
  const r = yinDetect(x, 0, windowLen, sr, { minHz: 70, maxHz: 900 });
  return r && r.confidence > 0.7 ? r.freq : 0;
}

// Smooth the note reading so the display does not flicker: median of the last few readings.
export function makeSmoother(size = 5) {
  const last = [];
  return (hz) => {
    last.push(hz); if (last.length > size) last.shift();
    const voiced = last.filter((v) => v > 0);
    if (voiced.length < Math.ceil(size / 2)) return 0;
    const s = [...voiced].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
}
