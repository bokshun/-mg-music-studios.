// One call that tunes a recorded mono take: detect pitch, build the correction, shift, and report what changed.
import { trackPitch, buildShiftCurve, normalizeTune, pitchAccuracy, guessKey } from './pitchMath.js';
import { psolaShift } from './pitchShift.js';

export function analyzeTake(samples, sampleRate) {
  const track = trackPitch(samples, sampleRate);
  return { track, guess: guessKey(track) };
}

// Returns the corrected samples plus before/after numbers the UI can show. Input is not modified.
export function tuneSamples(samples, sampleRate, settings, analysis) {
  const s = normalizeTune(settings);
  const track = analysis?.track ?? trackPitch(samples, sampleRate);
  const curve = buildShiftCurve(track, s);
  const samplesOut = psolaShift(samples, sampleRate, track, curve.cents);
  // Re-measure the result so the report reflects what was actually produced, not what was intended.
  const after = trackPitch(samplesOut, sampleRate);
  return {
    samples: samplesOut,
    settings: s,
    track,
    afterTrack: after,
    before: pitchAccuracy(track, s.key, s.scale),
    after: pitchAccuracy(after, s.key, s.scale),
  };
}
