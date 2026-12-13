import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../lib/fxMath.js';

const VERSIONS = [['wet', 'With effects'], ['dry', 'Original (no effects)'], ['tuned', 'Tuned']];

// Compare two takes: one Play button and one position, and A / B switches between takes at the same point in the song,
// so you can hear exactly what changed. Plays the takes as recorded; nothing is changed or saved.
export default function TakeCompare({ takes }) {
  const [aId, setAId] = useState(null);
  const [bId, setBId] = useState(null);
  const [version, setVersion] = useState('wet');
  const [active, setActive] = useState('A');
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const refA = useRef(null); const refB = useRef(null);

  const a = takes.find((t) => t.id === aId) ?? takes[1];
  const b = takes.find((t) => t.id === bId) ?? takes[0];
  const url = (t, v) => (v === 'tuned' ? t?.tuned?.url : v === 'dry' ? t?.dryUrl : t?.wetUrl);
  const urlA = url(a, version); const urlB = url(b, version);
  const cur = () => (active === 'A' ? refA.current : refB.current);

  useEffect(() => {
    let raf; const tick = () => { const el = cur(); if (el) setPos(el.currentTime); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [active, aId, bId, version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (takes.length < 2) return null;
  const dur = Math.max(refA.current?.duration || 0, refB.current?.duration || 0, a?.seconds || 0, b?.seconds || 0);

  const stopBoth = () => { refA.current?.pause(); refB.current?.pause(); setPlaying(false); };
  const toggle = () => { const el = cur(); if (!el) return; if (playing) stopBoth(); else el.play().then(() => setPlaying(true)).catch(() => {}); };
  const switchTo = (which) => {
    if (which === active) return;
    const from = cur(); const to = which === 'A' ? refA.current : refB.current;
    const at = from?.currentTime || 0; const was = playing;
    from?.pause(); if (to) { to.currentTime = at; if (was) to.play().catch(() => {}); }
    setActive(which);
  };
  const seek = (v) => { [refA.current, refB.current].forEach((el) => { if (el) el.currentTime = v; }); setPos(v); };
  const missing = (t) => version === 'tuned' && !t?.tuned;

  return (
    <div className="card compare" aria-label="Compare takes">
      <h3>Compare two takes</h3>
      <div className="fx-grid">
        <label><span>Take A</span><select value={a?.id} onChange={(e) => { stopBoth(); setAId(e.target.value); }}>{takes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label><span>Take B</span><select value={b?.id} onChange={(e) => { stopBoth(); setBId(e.target.value); }}>{takes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label><span>Version</span><select value={version} onChange={(e) => { stopBoth(); setVersion(e.target.value); }}>{VERSIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      {(missing(a) || missing(b)) && <p className="muted">A take has no tuned copy yet. Press Tune on it first, or pick another version.</p>}
      {urlA && <audio ref={refA} src={urlA} preload="auto" onEnded={stopBoth} />}
      {urlB && <audio ref={refB} src={urlB} preload="auto" onEnded={stopBoth} />}
      <div className="row">
        <button className="primary" disabled={!urlA || !urlB} onClick={toggle}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <div className="abswitch" role="group" aria-label="Which take you hear">
          <button className={active === 'A' ? 'ghost on' : 'ghost'} aria-pressed={active === 'A'} onClick={() => switchTo('A')}>A: {a?.name}</button>
          <button className={active === 'B' ? 'ghost on' : 'ghost'} aria-pressed={active === 'B'} onClick={() => switchTo('B')}>B: {b?.name}</button>
        </div>
        <span className="muted">{formatTime(pos)} / {formatTime(dur)}</span>
      </div>
      <input type="range" min="0" max={dur || 1} step="0.05" value={Math.min(pos, dur || 1)} onChange={(e) => seek(Number(e.target.value))} aria-label="Position" style={{ width: '100%' }} />
      <p className="muted">Press A or B while it plays to jump between takes at the same spot.</p>
    </div>
  );
}
