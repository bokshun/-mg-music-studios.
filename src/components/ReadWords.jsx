import { useRef, useState } from 'react';
import { LANGUAGES, checkWordsLength, mergeWords } from '../lib/wordsText.js';
import { readWords, ReadCancelled } from '../lib/wordsRunner.js';
import { separateSong } from '../lib/stemRunner.js';
import { formatDuration, formatMegabytes } from '../lib/stemSplit.js';

// Reads the words out of a song the person already has (for example one made on another site).
// The result is a rough first draft, shown for them to fix before it goes into the words box.
export default function ReadWords({ words, onUse }) {
  const [song, setSong] = useState(null); // { name, channels, rate, duration, buffer }
  const [language, setLanguage] = useState('');
  const [clean, setClean] = useState(true);
  const [phase, setPhase] = useState('idle'); // idle | working | done
  const [status, setStatus] = useState('');
  const [dl, setDl] = useState(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const cancelled = useRef(false);

  async function pick(file) {
    if (!file) return;
    setError(''); setDraft(''); setPhase('idle'); setSong(null);
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      ctx.close?.();
      const check = checkWordsLength(buffer.duration);
      if (!check.ok) { setError(check.message); return; }
      setSong({ name: file.name, buffer, duration: buffer.duration });
    } catch (err) {
      setError(`Could not read ${file.name}. ${err?.message ?? 'Try a WAV or MP3 file.'}`);
    }
  }

  async function run() {
    if (!song) return;
    cancelled.current = false;
    setError(''); setDraft(''); setDl(null); setPhase('working');
    try {
      let input = { channels: [song.buffer.getChannelData(0), song.buffer.getChannelData(Math.min(1, song.buffer.numberOfChannels - 1))], rate: song.buffer.sampleRate };
      if (clean) {
        // Pull the voice out first so the music does not confuse the word-reader.
        const out = await separateSong(song.buffer, { isCancelled: () => cancelled.current, onStatus: setStatus, onDownload: (loaded, total) => setDl({ loaded, total }) });
        input = { channels: [out.vocals.left, out.vocals.right], rate: 44100 };
        setDl(null);
      }
      const text = await readWords(input, { language, isCancelled: () => cancelled.current, onStatus: setStatus, onDownload: (loaded, total) => setDl({ loaded, total }) });
      setDraft(text); setPhase('done');
      if (!text.trim()) setError('No words were found. Try a different language, or turn on "Clean the voice first".');
    } catch (err) {
      setPhase('idle');
      if (err instanceof ReadCancelled || cancelled.current) setError('Stopped. Nothing was changed.');
      else setError(`Reading the words did not finish. ${err?.message ?? ''} Your words box is untouched.`);
    }
  }

  const downloading = phase === 'working' && dl && dl.total > 0 && dl.loaded < dl.total;

  return (
    <div className="readwords">
      <h3>Read the words from a song</h3>
      <p className="muted">Have a song from somewhere else? Load it here and the studio listens for the words, on this device. It is a rough first draft: read it and fix anything it got wrong. Only use songs you have the right to use.</p>
      <div className="row">
        <label className="ghost filebtn">Choose a song
          <input type="file" accept="audio/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {song && <span className="muted">{song.name} · {formatDuration(song.duration)}</span>}
      </div>
      {song && phase !== 'working' && (
        <>
          <div className="row">
            <label className="bpm">Language
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} /> Clean the voice first (slower, usually better)</label>
          </div>
          <p className="muted">The first time, it downloads the AI tools{clean ? ' (a big download for the voice cleaner)' : ' (about 80 MB)'}. After that they are kept on this device.</p>
          <button className="primary" onClick={run}>Read the words</button>
        </>
      )}
      {phase === 'working' && (
        <div role="status">
          <p className="muted">{status}</p>
          {downloading && <p className="muted">Downloading {formatMegabytes(dl.loaded)} of {formatMegabytes(dl.total)}</p>}
          <button className="ghost" onClick={() => { cancelled.current = true; }}>Stop</button>
        </div>
      )}
      {phase === 'done' && draft.trim() && (
        <>
          <textarea className="lyrics" rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Words found" />
          <div className="row">
            <button className="primary" onClick={() => { onUse(mergeWords(words, draft, 'replace')); setPhase('idle'); setSong(null); setDraft(''); }}>Use these words</button>
            {words.trim() && <button className="ghost" onClick={() => { onUse(mergeWords(words, draft, 'append')); setPhase('idle'); setSong(null); setDraft(''); }}>Add below my words</button>}
          </div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
