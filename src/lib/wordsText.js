// Pure helpers for turning a speech-to-text result into lines a person can fix by hand.

export const WORD_MAX_MINUTES = 8;
export const MODEL_ID = 'Xenova/whisper-base';
export const LANGUAGES = [
  { id: '', label: 'Detect the language' },
  { id: 'english', label: 'English' },
  { id: 'spanish', label: 'Spanish' },
  { id: 'tagalog', label: 'Tagalog' },
  { id: 'japanese', label: 'Japanese' },
  { id: 'korean', label: 'Korean' },
];

export function checkWordsLength(seconds) {
  if (!(seconds > 0)) return { ok: false, message: 'That file seems to be empty.' };
  if (seconds > WORD_MAX_MINUTES * 60) return { ok: false, message: `That song is longer than ${WORD_MAX_MINUTES} minutes. Try a shorter one.` };
  return { ok: true };
}

// Average two channels into one and resample to the 16 kHz the speech model wants.
// `channels` is an array of Float32Arrays at `rate`. Linear interpolation is fine for speech.
export function toMono16k(channels, rate) {
  const n = channels[0].length;
  const mono = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) mono[i] += ch[i] / channels.length;
  if (rate === 16000) return mono;
  const outLen = Math.max(1, Math.floor((n * 16000) / rate));
  const out = new Float32Array(outLen);
  const ratio = rate / 16000;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const a = Math.floor(pos);
    const b = Math.min(a + 1, n - 1);
    const f = pos - a;
    out[i] = mono[a] * (1 - f) + mono[b] * f;
  }
  return out;
}

const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '').replace(/\s+/g, ' ').trim();

// Speech models sometimes get stuck and repeat one line over and over on music. Keep at most
// `max` copies in a row (a real chorus repeats a few times, not dozens).
export function dropRunaways(lines, max = 4) {
  const out = [];
  let run = 0;
  for (const line of lines) {
    const prev = out.length ? norm(out[out.length - 1]) : null;
    if (prev !== null && norm(line) === prev) run += 1; else run = 1;
    if (run <= max) out.push(line);
  }
  return out;
}

// chunks: [{ text, timestamp: [start, end] }]. Starts a new line after a pause of `gap` seconds
// or when a line gets longer than `maxWords`.
export function chunksToLines(chunks, { gap = 1.0, maxWords = 9 } = {}) {
  const lines = [];
  let cur = [];
  let lastEnd = null;
  const flush = () => { if (cur.length) lines.push(cur.join(' ').replace(/\s+/g, ' ').trim()); cur = []; };
  for (const c of chunks || []) {
    const text = String(c.text ?? '').trim();
    if (!text) continue;
    const start = c.timestamp?.[0];
    const end = c.timestamp?.[1];
    const pause = lastEnd !== null && typeof start === 'number' && start - lastEnd > gap;
    if (pause) flush();
    cur.push(text);
    if (cur.join(' ').split(/\s+/).length >= maxWords) flush();
    if (typeof end === 'number') lastEnd = end;
  }
  flush();
  return dropRunaways(lines.filter(Boolean));
}

// Where the words go: replace what is there, or add below it.
export function mergeWords(existing, found, mode) {
  const f = String(found ?? '').trim();
  const e = String(existing ?? '').trim();
  if (!f) return existing ?? '';
  if (mode === 'replace' || !e) return f;
  return `${e}\n\n${f}`;
}
