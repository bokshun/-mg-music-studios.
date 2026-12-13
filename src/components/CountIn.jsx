import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { audioCtx, scheduleCountIn, startMetronome } from '../lib/tonePlayer.js';
import { countInSeconds } from '../lib/practiceMath.js';

// Count-in and click for recording. Off by default. The click plays in your headphones through its own audio
// context, so it is never recorded. The room calls run() before it starts recording.
const CountIn = forwardRef(function CountIn(_, ref) {
  const [on, setOn] = useState(false);
  const [bpm, setBpm] = useState(96);
  const [beats, setBeats] = useState(4);
  const [during, setDuring] = useState(false);
  const [volume, setVolume] = useState(0.6);
  const [beat, setBeat] = useState(0); // 0 = not counting
  const timers = useRef([]);
  const stopClick = useRef(null);
  const resolveRun = useRef(null);
  const settings = useRef({}); settings.current = { on, bpm, beats, during, volume };

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  useImperativeHandle(ref, () => ({
    enabled: () => settings.current.on,
    // Resolves true when the count-in finishes, false if it was cancelled.
    run() {
      const s = settings.current;
      if (!s.on) return Promise.resolve(true);
      return new Promise((resolve) => {
        try {
          const c = audioCtx();
          const start = c.currentTime + 0.15;
          scheduleCountIn(s.bpm, s.beats, start, s.volume);
          const per = 60 / s.bpm;
          for (let i = 0; i < s.beats; i++) timers.current.push(setTimeout(() => setBeat(i + 1), (0.15 + i * per) * 1000));
          resolveRun.current = resolve;
          timers.current.push(setTimeout(() => { setBeat(0); resolveRun.current = null; resolve(true); }, (0.15 + countInSeconds(s.bpm, s.beats)) * 1000));
        } catch { setBeat(0); resolve(true); } // no sound available: just record
      });
    },
    cancel() { clearTimers(); setBeat(0); resolveRun.current?.(false); resolveRun.current = null; },
    startClick() {
      const s = settings.current;
      if (!s.on || !s.during) return;
      try { stopClick.current?.(); stopClick.current = startMetronome(s.bpm, audioCtx().currentTime + 0.05, s.volume); } catch { /* no sound */ }
    },
    stopClick() { stopClick.current?.(); stopClick.current = null; },
  }), []);

  return (
    <section className="card countin" aria-label="Count-in and click">
      <div className="row">
        <h2>Count-in and click</h2>
        <label className="toggle"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Count me in</label>
      </div>
      {on && (
        <div className="fx-grid">
          <label><span>Tempo: <strong>{bpm} BPM</strong></span>
            <input type="range" min="50" max="180" step="1" value={bpm} onChange={(e) => setBpm(Number(e.target.value))} /></label>
          <label><span>Count-in beats: <strong>{beats}</strong></span>
            <input type="range" min="1" max="8" step="1" value={beats} onChange={(e) => setBeats(Number(e.target.value))} /></label>
          <label><span>Click volume: <strong>{Math.round(volume * 100)}%</strong></span>
            <input type="range" min="0.1" max="1" step="0.05" value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></label>
          <label className="toggle"><input type="checkbox" checked={during} onChange={(e) => setDuring(e.target.checked)} /> Keep the click going while I record</label>
        </div>
      )}
      <p className="muted">{on ? 'Press Record: you will hear the count, then recording starts on the beat. Headphones, so the click is not picked up by the mic.' : 'Turn on to get a click count before recording starts.'}</p>
      {beat > 0 && <div className="countnum" role="status" aria-live="assertive">{beat}</div>}
    </section>
  );
});

export default CountIn;
