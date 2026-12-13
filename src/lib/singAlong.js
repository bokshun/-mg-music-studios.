// Sing-along helpers for the Vocal Practice Room: read lyrics (plain text, LRC or JSON), find the line being
// sung at a given time, and work out how much of that line to fill in gold (karaoke style).
// Pure functions, no browser APIs and no dependencies, so they are easy to test.
//
// A line is { text, start?, end? } with times in seconds. A line with no start is "untimed".

const WORD_CAP = 0.55; // a word never takes longer than this to fill, unless it is the last one on the line
const DEFAULT_LINE = 4; // seconds a line lasts when nothing says when it ends
const LEAD = 0.15; // light up a line a moment early so you can read it before you sing it

function clean(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function fromJson(data) {
  const arr = Array.isArray(data) ? data : data?.lines;
  if (!Array.isArray(arr)) return null;
  const lines = [];
  for (const item of arr) {
    if (typeof item === 'string') { if (clean(item)) lines.push({ text: clean(item) }); continue; }
    const text = clean(item?.text);
    if (!text) continue;
    const start = Number.isFinite(item.start) ? item.start : Array.isArray(item.starts) && Number.isFinite(item.starts[0]) ? item.starts[0] : undefined;
    const line = { text };
    if (start !== undefined) {
      line.start = start;
      if (Number.isFinite(item.end) && item.end > start) line.end = item.end;
    }
    lines.push(line);
  }
  return lines;
}

// [mm:ss.xx] text  (several stamps in front of one line are allowed)
function fromLrc(raw) {
  const stamp = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const out = [];
  for (const row of raw.split(/\r?\n/)) {
    const stamps = [...row.matchAll(stamp)];
    if (!stamps.length) continue;
    const text = clean(row.replace(stamp, ''));
    if (!text) continue;
    for (const m of stamps) {
      const frac = m[3] ? Number(`0.${m[3]}`) : 0;
      out.push({ text, start: Number(m[1]) * 60 + Number(m[2]) + frac });
    }
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

export function fillEnds(lines) {
  const out = lines.map((l) => ({ ...l }));
  for (let i = 0; i < out.length; i++) {
    const l = out[i];
    if (l.start === undefined) continue;
    const next = out.slice(i + 1).find((x) => x.start !== undefined);
    const limit = next ? next.start : l.start + DEFAULT_LINE;
    if (l.end === undefined || l.end > limit || l.end <= l.start) l.end = Math.max(l.start + 0.1, Math.min(limit, l.start + DEFAULT_LINE * 2));
  }
  return out;
}

// Returns { lines, timed, format }. `timed` is true when every line has a start time.
export function parseLyrics(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { lines: [], timed: false, format: 'empty' };
  if (text[0] === '[' || text[0] === '{') {
    try {
      const lines = fromJson(JSON.parse(text));
      if (lines) return { lines: fillEnds(lines), timed: lines.length > 0 && lines.every((l) => l.start !== undefined), format: 'json' };
    } catch { /* not JSON: could be LRC, which also starts with [ */ }
  }
  const lrc = fromLrc(text);
  if (lrc.length) return { lines: fillEnds(lrc), timed: true, format: 'lrc' };
  const plain = text.split(/\r?\n/).map(clean).filter(Boolean).map((t) => ({ text: t }));
  return { lines: plain, timed: false, format: 'text' };
}

// Untimed lyrics spread across the song by how long each line is. Only a rough guide: use Tap to time for real timing.
export function spreadEvenly(lines, duration, from = 0) {
  if (!lines.length || !(duration > from)) return lines.map((l) => ({ text: l.text }));
  const weights = lines.map((l) => Math.max(8, l.text.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let t = from;
  const out = lines.map((l, i) => {
    const start = t; t += ((duration - from) * weights[i]) / total;
    return { text: l.text, start, end: t };
  });
  return out;
}

// Index of the line to show at time t, or -1 before the first line.
export function activeLine(lines, t) {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start === undefined) break;
    if (lines[i].start - LEAD <= t) idx = i; else break;
  }
  return idx;
}

// Word spans for filling a line: [{ c0, c1, t0, t1 }] where c is the fraction of the line's characters.
export function wordSpans(line) {
  const words = line.text.split(' ');
  const total = line.text.length || 1;
  const start = line.start ?? 0;
  const end = line.end ?? start + DEFAULT_LINE;
  const lens = words.map((w) => w.length + 1);
  const sum = lens.reduce((a, b) => a + b, 0);
  let c = 0; let acc = 0;
  return words.map((w, i) => {
    const c0 = c / total; c += w.length + (i < words.length - 1 ? 1 : 0); const c1 = Math.min(1, c / total);
    const t0 = start + ((end - start) * acc) / sum; acc += lens[i];
    const natural = start + ((end - start) * acc) / sum;
    const t1 = i === words.length - 1 ? end : Math.min(natural, t0 + WORD_CAP);
    return { c0, c1, t0, t1: Math.max(t1, t0 + 0.05) };
  });
}

// 0..1: how much of the line has been sung at time t.
export function lineFill(line, t) {
  if (line.start === undefined || t < line.start) return 0;
  const spans = wordSpans(line);
  for (const s of spans) {
    if (t < s.t1) return Math.max(0, Math.min(1, s.c0 + ((s.c1 - s.c0) * Math.max(0, t - s.t0)) / (s.t1 - s.t0)));
  }
  return 1;
}

// Tap to time: stamp one line's start, clearing anything after it, then recompute the ends.
export function stampLine(lines, index, t) {
  const out = lines.map((l, i) => (i < index ? { ...l } : i === index ? { text: l.text, start: Math.max(0, t) } : { text: l.text }));
  return fillEnds(out);
}

export function clearTimes(lines) {
  return lines.map((l) => ({ text: l.text }));
}

function lrcStamp(sec) {
  const total = Math.max(0, sec);
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `[${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}]`;
}

// LRC is the common karaoke text format, so a tap-timed song can be saved and loaded again.
export function linesToLrc(lines) {
  return lines.filter((l) => l.start !== undefined).map((l) => `${lrcStamp(l.start)}${l.text}`).join('\n') + '\n';
}
