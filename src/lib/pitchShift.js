// Time-domain pitch shifting (TD-PSOLA) driven by a per-frame pitch track and a per-frame shift in cents.
// Duration is preserved. Written for this repo from the standard PSOLA method; no third-party code.
//
// Idea: cut the recording into one-period grains centred on pitch peaks ("marks"), then re-place the
// grains closer together (higher pitch) or further apart (lower pitch) and overlap-add them.
//
// Known limits, stated honestly: formants move with the pitch (fine for a few semitones, chipmunk-like
// for large shifts), it works on one voice only (mono, monophonic), and it needs the pitch track to be right.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function frameValue(arr, hop, sample) {
  const x = sample / hop;
  const i = Math.floor(x);
  if (i < 0 || i >= arr.length) return 0;
  return arr[i];
}

// Linear interpolation of a per-frame curve at a sample position.
function interp(arr, hop, sample) {
  const x = clamp(sample / hop, 0, arr.length - 1);
  const i = Math.floor(x);
  const j = Math.min(arr.length - 1, i + 1);
  return arr[i] + (arr[j] - arr[i]) * (x - i);
}

// Place analysis marks one pitch period apart through voiced stretches, snapping each to the nearest
// waveform peak so that grains line up, and at a steady 10 ms through unvoiced stretches.
export function findMarks(x, sampleRate, track) {
  const { hop, freq } = track;
  const N = x.length;
  const marks = []; const voiced = [];
  const unvoicedPeriod = Math.round(sampleRate * 0.01);
  const peakIn = (lo, hi) => {
    let best = Math.max(0, lo); let bv = -Infinity;
    for (let i = Math.max(0, Math.floor(lo)); i <= Math.min(N - 1, Math.floor(hi)); i++) { if (x[i] > bv) { bv = x[i]; best = i; } }
    return best;
  };
  let cur = 0;
  let prevVoiced = false;
  while (cur < N) {
    const f = frameValue(freq, hop, cur);
    const isVoiced = f > 0;
    const period = isVoiced ? sampleRate / f : unvoicedPeriod;
    if (isVoiced && !prevVoiced) cur = peakIn(cur, cur + period); // first voiced mark: start on a peak
    marks.push(cur); voiced.push(isVoiced);
    prevVoiced = isVoiced;
    let next = cur + period;
    if (isVoiced && frameValue(freq, hop, next) > 0) next = peakIn(next - 0.25 * period, next + 0.25 * period);
    cur = Math.round(Math.max(next, cur + Math.max(2, 0.5 * period)));
  }
  return { marks, voiced };
}

// Shift the pitch of mono samples. `shiftCents` has one value per pitch-track frame (same hop).
export function psolaShift(x, sampleRate, track, shiftCents) {
  const N = x.length;
  const out = new Float32Array(N);
  const weight = new Float32Array(N);
  const { marks, voiced } = findMarks(x, sampleRate, track);
  if (marks.length < 3) return Float32Array.from(x);

  let k = 0;
  let ts = marks[0];
  while (ts < N) {
    // Nearest analysis mark to the synthesis position (both only move forward).
    while (k + 1 < marks.length && Math.abs(marks[k + 1] - ts) < Math.abs(marks[k] - ts)) k++;
    const m = marks[k];
    const left = k > 0 ? m - marks[k - 1] : marks[k + 1] - m;
    const right = k < marks.length - 1 ? marks[k + 1] - m : left;
    // Step by the gap to the next mark, so with no shift the grains land exactly where they came from.
    const period = right;
    const ratio = voiced[k] ? Math.pow(2, interp(shiftCents, track.hop, ts) / 1200) : 1;

    // One Hann-shaped grain spanning a period either side of the mark, added at the synthesis position.
    const c = Math.round(ts);
    for (let i = -left; i <= right; i++) {
      const src = m + i; const dst = c + i;
      if (src < 0 || src >= N || dst < 0 || dst >= N) continue;
      const span = i < 0 ? left : right;
      const w = 0.5 * (1 + Math.cos((Math.PI * i) / Math.max(1, span)));
      out[dst] += x[src] * w;
      weight[dst] += w;
    }
    ts += period / ratio;
  }
  // Overlapping grains add up to a varying total, so divide it out to keep the level steady.
  for (let i = 0; i < N; i++) out[i] = weight[i] > 1e-3 ? out[i] / weight[i] : x[i];
  return out;
}
