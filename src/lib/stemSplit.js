// Pure helpers for the "Split a song" step. No browser calls in here so they can be tested.
// The AI itself (Demucs) is loaded by stemRunner.js only when the person presses Split.

export const MODEL_RATE = 44100; // the model works at 44.1 kHz stereo
export const MODEL_SEGMENT = 343980; // samples the model sees at once (about 7.8 s)
export const SEGMENT_OVERLAP = 0.25;
export const MAX_MINUTES = 6; // four stems of stereo float audio get large; this keeps memory safe

// Return exactly two channels (a mono file is copied to both sides).
export function toStereo(channels) {
  if (!channels || !channels.length) throw new Error('No audio to split.');
  const left = channels[0];
  const right = channels.length > 1 ? channels[1] : channels[0];
  return [left, right];
}

// How many model passes a song of this length needs.
export function planSegments(samples) {
  if (!(samples > 0)) return 0;
  const stride = Math.floor(MODEL_SEGMENT * (1 - SEGMENT_OVERLAP));
  return Math.max(1, Math.ceil((samples - MODEL_SEGMENT) / stride) + 1);
}

// Is this song short enough to split on this device? Returns { ok, message }.
export function checkLength(seconds, maxMinutes = MAX_MINUTES) {
  if (!(seconds > 0)) return { ok: false, message: 'That file has no audio in it.' };
  if (seconds > maxMinutes * 60) {
    return { ok: false, message: `This song is ${formatDuration(seconds)} long. For now, the splitter handles songs up to ${maxMinutes} minutes. Trim the file first.` };
  }
  return { ok: true, message: '' };
}

// Add stems together (for the instrumental: drums + bass + other). Each stem is { left, right }.
// If the sum would clip, the whole result is lowered a little. Returns { left, right, scaled }.
export function sumStems(stems) {
  if (!stems.length) throw new Error('Nothing to add together.');
  const n = stems[0].left.length;
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (const s of stems) {
    if (s.left.length !== n || s.right.length !== n) throw new Error('The stems are not the same length.');
    for (let i = 0; i < n; i++) { left[i] += s.left[i]; right[i] += s.right[i]; }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(left[i]); const b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  let scaled = false;
  if (peak > 1) {
    const g = 0.99 / peak;
    for (let i = 0; i < n; i++) { left[i] *= g; right[i] *= g; }
    scaled = true;
  }
  return { left, right, scaled };
}

// Keep a single stem inside -1..1 too (the model can overshoot slightly).
export function limitStem(stem) {
  const { left, right } = stem;
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    const a = Math.abs(left[i]); const b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  if (peak <= 1) return { left, right, scaled: false };
  const g = 0.99 / peak;
  const l = new Float32Array(left.length); const r = new Float32Array(right.length);
  for (let i = 0; i < left.length; i++) { l[i] = left[i] * g; r[i] = right[i] * g; }
  return { left: l, right: r, scaled: true };
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatMegabytes(bytes) {
  return `${Math.round(bytes / 1048576)} MB`;
}

// A plain-words promise about speed. It is a range because it depends on the device.
export function speedNote(hasWebGpu, seconds) {
  if (hasWebGpu) {
    return `This device can use its graphics chip, which is the fast route. On a good chip this song takes roughly ${formatDuration(seconds / 3)}; weaker devices take longer.`;
  }
  return 'This browser cannot use the graphics chip, so it will use the slower route. A 3-minute song can take 10 minutes or more. Chrome or Edge on a laptop with a graphics chip is much faster.';
}

export function stemNames(songName) {
  const base = (songName || 'Song').replace(/\.[^.]+$/, '');
  return { vocals: `${base} - Vocals`, instrumental: `${base} - Instrumental` };
}
