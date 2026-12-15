import { useEffect, useMemo, useRef, useState } from 'react';
import { BeatEngine, renderLoop } from '../lib/beatEngine.js';
import {
  STEPS, BPM_LIMITS, DRUM_ROWS, KEYS, MINOR_SCALE, TRACK_LIMITS,
  clampBpm, emptyBeat, dancehallStarter, STARTERS, toggleDrum, setNote, countNotes, degreeFrequency,
} from '../lib/beatMath.js';
import { encodeWav } from '../lib/fxMath.js';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const NOTE_NAMES = ['1', '2', '3', '4', '5', '6', '7'];

export default function CreateRoom({ onBack, initial = null, onUseBeat = null }) {
  const supported = BeatEngine.isSupported();
  const engine = useRef(null);
  const [beat, setBeat] = useState(() => initial?.beat ?? dancehallStarter());
  const [bpm, setBpm] = useState(initial?.bpm ?? BPM_LIMITS.default);
  const [keyIndex, setKeyIndex] = useState(initial?.keyIndex ?? 0);
  const [mutes, setMutes] = useState({ drums: false, bass: false, keys: false });
  const [volumes, setVolumes] = useState({ drums: 0, bass: 0, keys: 0 });
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const [degree, setDegree] = useState(0); // the note a tap on Bass or Keys will place
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const state = useRef({ beat, bpm, keyIndex, mutes });
  state.current = { beat, bpm, keyIndex, mutes };

  const getEngine = () => {
    if (!engine.current) {
      engine.current = new BeatEngine();
      engine.current.onStep = setStep;
    }
    return engine.current;
  };
  useEffect(() => () => { engine.current?.close(); engine.current = null; }, []);
  useEffect(() => { for (const id of Object.keys(volumes)) engine.current?.setVolume(id, volumes[id]); }, [volumes]);

  async function togglePlay() {
    setError('');
    try {
      const e = getEngine();
      if (playing) { e.stop(); setPlaying(false); return; }
      for (const id of Object.keys(volumes)) e.setVolume(id, volumes[id]);
      await e.start(() => state.current);
      setPlaying(true);
    } catch (err) { setError(err?.message || 'Sound could not start.'); }
  }

  async function pad(kind) {
    try { await getEngine().preview(kind); } catch { /* sound unavailable */ }
  }

  async function tapMelodic(track, i) {
    const next = setNote(beat, track, i, degree);
    setBeat(next);
    if (next[track][i] !== null) {
      try { await getEngine().preview(track, keyIndex, degreeFrequency(keyIndex, degree, track === 'bass' ? 2 : 4)); } catch { /* ignore */ }
    }
  }

  async function saveWav() {
    setError(''); setBusy('Saving your beat…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const out = await renderLoop({ beat, bpm, keyIndex, mutes, volumes, bars: 4 });
      download(new Blob([encodeWav(out.channels, out.sampleRate)], { type: 'audio/wav' }), `MG-beat-${bpm}bpm.wav`);
    } catch (err) { setError(err?.message || 'Could not save the beat.'); }
    setBusy('');
  }

  const empty = useMemo(() => countNotes(beat) === 0, [beat]);

  if (!supported) return <div className="lobby"><button className="ghost" onClick={onBack}>← Back to the lobby</button><p className="error" role="alert">This browser cannot make sound. Try a current Chrome, Edge, Safari or Firefox.</p></div>;

  const cell = (on, i, onClick, label) => (
    <button key={i} className={`step ${on ? 'on' : ''} ${step === i ? 'now' : ''} ${i % 4 === 0 ? 'beatstart' : ''}`} onClick={onClick} aria-pressed={on} aria-label={`${label}, step ${i + 1}`} />
  );

  const trackHead = (id, title) => (
    <div className="row trackhead">
      <strong>{title}</strong>
      <button className={`ghost ${mutes[id] ? 'on' : ''}`} onClick={() => setMutes((m) => ({ ...m, [id]: !m[id] }))} aria-pressed={mutes[id]}>Mute</button>
      <label className="vol">Volume {volumes[id] > 0 ? '+' : ''}{volumes[id]} dB
        <input type="range" min={TRACK_LIMITS.volumeDb.min} max={TRACK_LIMITS.volumeDb.max} step="1" value={volumes[id]} onChange={(e) => setVolumes((v) => ({ ...v, [id]: Number(e.target.value) }))} />
      </label>
    </div>
  );

  return (
    <div className="lobby create">
      <header className="bar">
        <div><p className="eyebrow">Marianas Grown Productions</p><h1>Create Music</h1></div>
        <button className="ghost" onClick={onBack}>← Back to the lobby</button>
      </header>
      <p className="muted">Make a beat in a few taps. Press Play, then tap squares to add or remove sounds. Everything stays on your device.</p>

      <section className="card transport">
        <div className="row">
          <button className="primary" onClick={togglePlay}>{playing ? 'Stop' : 'Play'}</button>
          <label className="bpm">Tempo (BPM)
            <input type="number" min={BPM_LIMITS.min} max={BPM_LIMITS.max} value={bpm} onChange={(e) => setBpm(clampBpm(e.target.value))} />
          </label>
          <label className="bpm">Key
            <select value={keyIndex} onChange={(e) => setKeyIndex(Number(e.target.value))}>
              {KEYS.map((k, i) => <option key={k} value={i}>{k} minor</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          {STARTERS.map((s) => (
            <button key={s.id} className="ghost" onClick={() => { setBeat(s.make()); setBpm(s.bpm); }}>{s.label} starter</button>
          ))}
          <button className="ghost" onClick={() => setBeat(emptyBeat())}>Clear all</button>
          <button className="ghost" onClick={saveWav} disabled={!!busy || empty}>Save beat as WAV</button>
          {onUseBeat && <button className="primary" disabled={empty} onClick={() => { engine.current?.stop(); onUseBeat({ beat, bpm, keyIndex }); }}>Use this beat in my song</button>}
        </div>
        {busy && <p className="muted" role="status">{busy}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <section className="card">
        <h3>Drum pads</h3>
        <p className="muted">Tap a pad to hear it.</p>
        <div className="pads">
          {DRUM_ROWS.map((r) => <button key={r.id} className="pad" onClick={() => pad(r.id)}>{r.label}</button>)}
        </div>
      </section>

      <section className="card">
        {trackHead('drums', 'Drums')}
        {DRUM_ROWS.map((r) => (
          <div key={r.id} className="steprow">
            <span className="rowlabel">{r.label}</span>
            <div className="steps">{beat.drums[r.id].map((on, i) => cell(on, i, () => setBeat((b) => toggleDrum(b, r.id, i)), r.label))}</div>
          </div>
        ))}
      </section>

      {['bass', 'keys'].map((t) => (
        <section key={t} className="card">
          {trackHead(t, t === 'bass' ? 'Bass' : 'Keys')}
          <label>Note to place
            <select value={degree} onChange={(e) => setDegree(Number(e.target.value))}>
              {MINOR_SCALE.map((_, d) => <option key={d} value={d}>Note {NOTE_NAMES[d]}{d === 0 ? ' (home note)' : ''}</option>)}
            </select>
          </label>
          <div className="steprow">
            <span className="rowlabel">{t === 'bass' ? 'Bass' : 'Keys'}</span>
            <div className="steps">
              {beat[t].map((n, i) => (
                <button key={i} className={`step ${n !== null ? 'on' : ''} ${step === i ? 'now' : ''} ${i % 4 === 0 ? 'beatstart' : ''}`} onClick={() => tapMelodic(t, i)} aria-pressed={n !== null} aria-label={`${t}, step ${i + 1}${n !== null ? `, note ${NOTE_NAMES[n]}` : ''}`}>
                  {n !== null ? NOTE_NAMES[n] : ''}
                </button>
              ))}
            </div>
          </div>
        </section>
      ))}

      <footer className="muted foot">Create Music · first version. Recording your voice over a beat, saving beats to your library and making beats together in a shared room are coming later.</footer>
    </div>
  );
}
