import { useRef, useState } from 'react';
import { MAX_MINUTES, checkLength, formatDuration, formatMegabytes, speedNote, stemNames } from '../lib/stemSplit.js';
import { separateSong, hasWebGpu, SplitCancelled } from '../lib/stemRunner.js';
import { encodeWav } from '../lib/fxMath.js';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Split a song into its voice and its music, on this device. `decode(file)` and `onAdd(list)` come from
// the Mixing Room, so this card never touches the audio the mixer already has.
export default function SplitSong({ decode, onAdd, onCoach }) {
  const [song, setSong] = useState(null); // { name, buffer, duration }
  const [phase, setPhase] = useState('idle'); // idle | working | done
  const [status, setStatus] = useState('');
  const [dl, setDl] = useState(null); // { loaded, total, cached }
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [added, setAdded] = useState(false);
  const cancelled = useRef(false);
  const gpu = hasWebGpu();

  async function pick(file) {
    if (!file) return;
    setError(''); setResult(null); setAdded(false); setPhase('idle'); setSong(null);
    try {
      const { buffer, duration } = await decode(file);
      const check = checkLength(duration);
      if (!check.ok) { setError(check.message); return; }
      setSong({ name: file.name, buffer, duration });
    } catch (err) {
      setError(`Could not read ${file.name}. ${err?.message ?? 'Try a WAV or MP3 file.'}`);
    }
  }

  async function run() {
    if (!song) return;
    cancelled.current = false;
    setError(''); setResult(null); setAdded(false); setDl(null); setProgress(0); setPhase('working');
    try {
      const out = await separateSong(song.buffer, {
        isCancelled: () => cancelled.current,
        onStatus: setStatus,
        onDownload: (loaded, total, cached) => setDl({ loaded, total, cached }),
        onProgress: setProgress,
      });
      setResult(out); setPhase('done');
    } catch (err) {
      setPhase('idle');
      if (err instanceof SplitCancelled || cancelled.current) setError('Stopped. Nothing was changed.');
      else setError(`The split did not finish. ${err?.message ?? ''} Your other tracks are untouched.`);
    }
  }

  function addToMix() {
    const names = stemNames(song.name);
    onAdd([
      { name: names.instrumental, left: result.instrumental.left, right: result.instrumental.right },
      { name: names.vocals, left: result.vocals.left, right: result.vocals.right },
    ]);
    setAdded(true);
  }

  // Hand the voice and the music straight to the Sing Coach (nothing is saved or uploaded).
  function sendToCoach() {
    onCoach({ name: song.name, vocals: { left: result.vocals.left, right: result.vocals.right }, instrumental: { left: result.instrumental.left, right: result.instrumental.right } });
  }

  function save(which) {
    const names = stemNames(song.name);
    const s = result[which];
    download(new Blob([encodeWav([s.left, s.right], 44100)], { type: 'audio/wav' }), `${names[which]}.wav`);
  }

  const downloading = phase === 'working' && dl && !dl.cached && dl.loaded < dl.total;

  return (
    <section className="card splitsong">
      <h3>Split a song</h3>
      <p className="muted">Pick a song and the studio separates the voice from the music, so you can sing your own voice over the music. It runs on this device. Nothing is uploaded, and it works wherever you are logged in.</p>
      <label>Song to split (WAV or MP3, up to {MAX_MINUTES} minutes)
        <input type="file" accept="audio/*" disabled={phase === 'working'} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>

      {song && phase !== 'working' && (
        <p className="muted">{song.name} · {formatDuration(song.duration)}. {speedNote(gpu, song.duration)} The first time, it also downloads the AI model (about 170 MB). After that, this browser keeps it.</p>
      )}
      {song && phase !== 'working' && <div className="row"><button className="primary" onClick={run}>{result ? 'Split again' : 'Split into voice and music'}</button></div>}

      {phase === 'working' && (
        <div role="status" className="splitprog">
          <p>{status}</p>
          {downloading && <progress value={dl.loaded} max={dl.total} aria-label="Model download" />}
          {downloading && <p className="muted">{formatMegabytes(dl.loaded)} of {formatMegabytes(dl.total)}</p>}
          {!downloading && progress > 0 && <progress value={progress} max="1" aria-label="Splitting progress" />}
          {!downloading && progress > 0 && <p className="muted">{Math.round(progress * 100)}%. Keep this tab open.</p>}
          <button className="ghost" onClick={() => { cancelled.current = true; setStatus('Stopping…'); }}>Cancel</button>
        </div>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {phase === 'done' && result && (
        <div>
          <p>Done. You now have the music without the voice, and the voice by itself.</p>
          {result.lowered && <p className="muted">One of them was a little loud, so its level was lowered slightly to avoid distortion.</p>}
          <div className="row">
            <button className="primary" onClick={addToMix} disabled={added}>{added ? 'Added to the mix below' : 'Add both to the mix'}</button>
            {onCoach && <button className="primary" onClick={sendToCoach}>🏆 Sing along with the coach</button>}
            <button className="ghost" onClick={() => save('instrumental')}>Save music as WAV</button>
            <button className="ghost" onClick={() => save('vocals')}>Save voice as WAV</button>
          </div>
        </div>
      )}
    </section>
  );
}
