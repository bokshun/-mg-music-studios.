import { useEffect, useRef, useState } from 'react';
import { KEYS, SCALES, midiToFreq, noteName } from '../lib/pitchMath.js';
import { scaleSequence } from '../lib/practiceMath.js';
import { audioCtx, playTone } from '../lib/tonePlayer.js';

const START_NOTES = Array.from({ length: 25 }, (_, i) => 48 + i); // C3 to C5

// Warm-up scales with a reference tone. Plays a scale up and back down (or holds one note) so you can sing it;
// the Live note card above uses the note being played as its target, so you can see how close you are.
// Sound goes through its own audio context, never into a take. Use headphones.
export default function WarmUp({ tune, onTarget }) {
  const [key, setKey] = useState(tune.key);
  const [scale, setScale] = useState(tune.scale);
  const [start, setStart] = useState(60);
  const [octaves, setOctaves] = useState(1);
  const [noteMs, setNoteMs] = useState(700);
  const [volume, setVolume] = useState(0.5);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(null);
  const timers = useRef([]); const stops = useRef([]);

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; stops.current.forEach((s) => s()); stops.current = []; };
  const finish = () => { clear(); setPlaying(false); setCurrent(null); onTarget(null); };
  useEffect(() => clear, []); // eslint-disable-line react-hooks/exhaustive-deps

  const seq = scaleSequence(key, scale, start, octaves);

  const play = () => {
    finish();
    let c; try { c = audioCtx(); } catch { return; }
    const t0 = c.currentTime + 0.1; const per = noteMs / 1000;
    setPlaying(true);
    seq.forEach((m, i) => {
      stops.current.push(playTone(midiToFreq(m), t0 + i * per, per * 0.92, volume * 0.4));
      timers.current.push(setTimeout(() => { setCurrent(m); onTarget(m); }, (0.1 + i * per) * 1000));
    });
    timers.current.push(setTimeout(finish, (0.1 + seq.length * per) * 1000));
  };

  const hold = () => {
    finish();
    let c; try { c = audioCtx(); } catch { return; }
    const m = seq[0]; setPlaying(true); setCurrent(m); onTarget(m);
    stops.current.push(playTone(midiToFreq(m), c.currentTime + 0.05, 8, volume * 0.4));
    timers.current.push(setTimeout(finish, 8100));
  };

  return (
    <section className="card fx warmup" aria-label="Warm-up">
      <h2>Warm-up</h2>
      <p className="muted">Pick a key and scale, then press <strong>Play scale</strong> and sing along with the notes, up and back down. The <strong>Live note</strong> card shows how close you are to each note. Use headphones.</p>
      <div className="fx-grid">
        <fieldset>
          <legend>Scale</legend>
          <label><span>Key</span><select value={key} onChange={(e) => { setKey(e.target.value); finish(); }}>{KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label><span>Scale</span><select value={scale} onChange={(e) => { setScale(e.target.value); finish(); }}>{Object.keys(SCALES).map((k) => <option key={k}>{k}</option>)}</select></label>
          <button className="ghost" onClick={() => { setKey(tune.key); setScale(tune.scale); finish(); }}>Use my pitch-correction key</button>
        </fieldset>
        <fieldset>
          <legend>Range and speed</legend>
          <label><span>Starts near</span><select value={start} onChange={(e) => { setStart(Number(e.target.value)); finish(); }}>{START_NOTES.map((m) => <option key={m} value={m}>{noteName(m)}</option>)}</select></label>
          <label><span>Octaves: <strong>{octaves}</strong></span><input type="range" min="1" max="2" step="1" value={octaves} onChange={(e) => { setOctaves(Number(e.target.value)); finish(); }} /></label>
          <label><span>Time per note: <strong>{noteMs} ms</strong></span><input type="range" min="300" max="1500" step="50" value={noteMs} onChange={(e) => setNoteMs(Number(e.target.value))} /></label>
          <label><span>Tone volume: <strong>{Math.round(volume * 100)}%</strong></span><input type="range" min="0.1" max="1" step="0.05" value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></label>
        </fieldset>
      </div>
      <div className="row">
        {!playing ? <button className="primary" onClick={play}>▶ Play scale</button> : <button className="primary rec" onClick={finish}>■ Stop</button>}
        <button className="ghost" disabled={playing} onClick={hold}>Hold the starting note</button>
        <span className="muted">{current !== null ? `Now: ${noteName(current)}` : `${seq.length} notes`}</span>
      </div>
    </section>
  );
}
