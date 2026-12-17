import { useEffect, useRef, useState } from 'react';
import { decodeBlobMono } from '../lib/tuneAudio.js';
import { buildTarget, checkTargetLength } from '../lib/coachTarget.js';
import { noteName } from '../lib/pitchMath.js';
import { formatTime } from '../lib/fxMath.js';

// Sing Coach (early): step 2. Load the original singer's vocal (the vocal stem from Split a song, or any vocal file)
// and see the notes the coach will compare you against. The live colours come next.
export default function CoachRoom({ onBack }) {
  const canvasRef = useRef(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);

  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setError(''); setTarget(null); setName(f.name); setBusy(true);
    try {
      const { samples, sampleRate } = await decodeBlobMono(f);
      const problem = checkTargetLength(samples.length / sampleRate);
      if (problem) throw new Error(problem);
      await new Promise((r) => setTimeout(r, 30)); // let "Reading the singer…" show before the heavy part
      setTarget(buildTarget(samples, sampleRate));
    } catch (err) { setError(err?.message || 'Could not read that file.'); }
    setBusy(false);
  }

  useEffect(() => { // piano roll: time across, pitch up; gold bars are notes, dots are breath marks
    const c = canvasRef.current; if (!c || !target?.range) return;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    const lo = Math.floor(target.range.lowMidi) - 2, hi = Math.ceil(target.range.highMidi) + 2; const span = Math.max(6, hi - lo);
    const x = (t) => (t / target.duration) * c.width; const y = (m) => c.height - ((m - lo) / span) * c.height;
    g.fillStyle = '#e0a43b'; for (const n of target.notes) g.fillRect(x(n.start), y(n.midi) - 3, Math.max(2, x(n.end) - x(n.start)), 6);
    g.fillStyle = '#a99bc2'; for (const b of target.breaths) { g.beginPath(); g.arc(x(b.at), c.height - 6, 3, 0, Math.PI * 2); g.fill(); }
  }, [target]);

  return (
    <div className="coachroom">
      <header className="vc-top"><button onClick={onBack}>← Back</button><h1>🏆 Sing Coach (early)</h1></header>
      <p className="muted">Step 1 of the coach: load the original singer's voice on its own (the vocal from Split a song). The coach will compare your singing with these notes. Live colours and stars are coming next. Your file stays on this device.</p>
      <section className="card">
        <label className="vc-file">Original vocal <input type="file" accept="audio/*" onChange={pick} aria-label="Choose the original vocal" /></label>
        {busy && <p className="muted" role="status">Reading the singer…</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      {target && (
        <section className="card" aria-label="The singer's notes">
          <h2>{name}</h2>
          <p className={target.quality.level === 'good' ? 'muted' : 'error'} role="status">{target.quality.message}</p>
          <ul className="coachstats">
            <li><strong>{target.notes.length}</strong> notes</li>
            <li><strong>{target.breaths.length}</strong> places to breathe</li>
            <li>Range <strong>{target.range ? `${target.range.low} to ${target.range.high}` : '—'}</strong></li>
            <li>Length <strong>{formatTime(target.duration)}</strong></li>
          </ul>
          {target.range && <canvas ref={canvasRef} width="480" height="160" className="vt-canvas" role="img" aria-label="The singer's notes over time" />}
          {target.notes.slice(0, 8).length > 0 && <p className="muted">First notes: {target.notes.slice(0, 8).map((n) => noteName(Math.round(n.midi))).join(', ')}</p>}
        </section>
      )}
    </div>
  );
}
