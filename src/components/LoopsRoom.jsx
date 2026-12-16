import { useEffect, useMemo, useRef, useState } from 'react';
import { BeatEngine, renderLoop } from '../lib/beatEngine.js';
import { MASTER_PRESETS, MASTER_LIMITS, presetNameFor } from '../lib/masterMath.js';
import { BPM_LIMITS, KEYS, clampBpm, countNotes } from '../lib/beatMath.js';
import { encodeWav } from '../lib/fxMath.js';
import {
  LOOP_ROWS, LOOP_COLS, previewVoice, defaultGrid, setCell, libraryFor, emptyActive, emptyQueued,
  queueCell, queueColumn, stopAll, applyQueued, assembleBeat, cellState,
} from '../lib/loopMath.js';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// A tiny picture of a loop: 16 little bars, taller where something plays.
function Mini({ rowId, data }) {
  const heights = Array.from({ length: 16 }, (_, i) => {
    if (rowId === 'drums') return ['kick', 'snare', 'hat', 'clap'].reduce((n, k) => n + (data[k][i] ? 1 : 0), 0) / 4;
    return data[i] === null ? 0 : 0.35 + (data[i] / 6) * 0.65;
  });
  return <span className="mini" aria-hidden="true">{heights.map((h, i) => <i key={i} style={{ height: `${Math.max(8, h * 100)}%` }} />)}</span>;
}

// The GarageBand-style way to build a beat: tap squares to start and stop loops, in time.
export default function LoopsRoom({ onBack, onOpenEditor }) {
  const supported = BeatEngine.isSupported();
  const engine = useRef(null);
  const [grid, setGrid] = useState(() => defaultGrid());
  const [bpm, setBpm] = useState(100);
  const [echo, setEcho] = useState(0);
  const [reverb, setReverb] = useState(0);
  const [master, setMaster] = useState(MASTER_PRESETS.Off);
  const [keyIndex, setKeyIndex] = useState(0);
  const [active, setActive] = useState(emptyActive);
  const [queued, setQueued] = useState(emptyQueued);
  const [playing, setPlaying] = useState(false);
  const [picker, setPicker] = useState(null); // { row, col } while choosing a loop for an empty square
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // The sound engine reads this on every step, so changes land on the beat without restarting.
  const live = useRef({ grid, active, queued, bpm, keyIndex, echo, reverb, master });
  live.current = { grid, active, queued, bpm, keyIndex, echo, reverb, master };

  const getEngine = () => {
    if (!engine.current) engine.current = new BeatEngine();
    return engine.current;
  };
  useEffect(() => () => { engine.current?.close(); engine.current = null; }, []);

  async function ensurePlaying() {
    const e = getEngine();
    if (e.playing) return;
    setError('');
    try {
      await e.start((step) => {
        const s = live.current;
        if (step === 0) {
          const next = applyQueued(s.active, s.queued);
          if (next.active.some((a, r) => a !== s.active[r]) || s.queued.some((q) => q !== undefined)) {
            live.current = { ...s, active: next.active, queued: next.queued };
            setActive(next.active); setQueued(next.queued);
          }
        }
        const cur = live.current;
        return { beat: assembleBeat(cur.grid, cur.active), bpm: cur.bpm, keyIndex: cur.keyIndex, mutes: {}, echo: cur.echo, reverb: cur.reverb, master: cur.master };
      });
      setPlaying(true);
    } catch (err) { setError(err?.message || 'Could not start the sound.'); }
  }

  // Starting from silence sounds right away. While music is playing, changes wait for the next bar.
  async function launch(makeQueue) {
    const e = getEngine();
    const nextQ = makeQueue(live.current.queued);
    if (!e.playing) {
      const ap = applyQueued(live.current.active, nextQ);
      live.current = { ...live.current, active: ap.active, queued: ap.queued };
      setActive(ap.active); setQueued(ap.queued);
    } else {
      live.current = { ...live.current, queued: nextQ };
      setQueued(nextQ);
    }
    await ensurePlaying();
  }

  async function tapCell(row, col) {
    if (!grid[row][col]) { setPicker({ row, col }); return; }
    await launch((q) => queueCell(grid, live.current.active, q, row, col));
  }

  async function launchColumn(col) {
    await launch((q) => queueColumn(grid, q, col));
  }

  function stopEverything() {
    engine.current?.stop();
    setPlaying(false);
    setActive(emptyActive()); setQueued(emptyQueued());
  }

  function choose(loop) {
    setGrid((g) => setCell(g, picker.row, picker.col, JSON.parse(JSON.stringify(loop))));
    const e = engine.current; if (e) e.preview(picker.row === 0 ? 'kick' : picker.row === 1 ? 'bass' : 'keys', keyIndex, picker.row === 2 ? 220 : 110, previewVoice(picker.row, loop)).catch(() => {});
    setPicker(null);
  }

  // The row name opens every loop and sound for that part. It fills the first empty square, or swaps the last one.
  function openMore(row) {
    const empty = grid[row].findIndex((c) => !c);
    setPicker({ row, col: empty >= 0 ? empty : LOOP_COLS - 1 });
  }

  function clearCell(row, col) {
    setGrid((g) => setCell(g, row, col, null));
    setActive((a) => a.map((x, r) => (r === row && x === col ? null : x)));
    setQueued((q) => q.map((x, r) => (r === row && x === col ? undefined : x)));
  }

  const current = useMemo(() => assembleBeat(grid, active), [grid, active]);
  const anything = countNotes(current) > 0;
  const columns = Array.from({ length: LOOP_COLS }, (_, i) => i);

  async function saveWav() {
    setError(''); setBusy('Saving…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const beat = assembleBeat(grid, active);
      const out = await renderLoop({ beat, bpm, keyIndex, mutes: {}, volumes: {}, bars: 8, echo, reverb, master });
      download(new Blob([encodeWav(out.channels, out.sampleRate)], { type: 'audio/wav' }), `MG-loops-${bpm}bpm.wav`);
    } catch (err) { setError(err?.message || 'Could not save.'); }
    setBusy('');
  }

  if (!supported) return <p className="error" role="alert">This browser cannot make sound. Try a current Chrome, Edge, Safari or Firefox.</p>;

  return (
    <div className="loops">
      <section className="card">
        <div className="row">
          <button className="primary" onClick={playing ? stopEverything : () => launchColumn(0)}>{playing ? '■ Stop' : '▶ Play'}</button>
          <label className="bpm">Tempo
            <input type="number" min={BPM_LIMITS.min} max={BPM_LIMITS.max} value={bpm} onChange={(e) => setBpm(clampBpm(e.target.value))} />
          </label>
          <label className="bpm">Key
            <select value={keyIndex} onChange={(e) => setKeyIndex(Number(e.target.value))}>
              {KEYS.map((k, i) => <option key={k} value={i}>{k} minor</option>)}
            </select>
          </label>
        </div>
        <div className="row fxrow">
          <label className="fx">Echo {Math.round(echo * 100)}%
            <input type="range" min="0" max="1" step="0.05" value={echo} onChange={(e) => setEcho(Number(e.target.value))} aria-label="Echo amount" />
          </label>
          <label className="fx">Reverb {Math.round(reverb * 100)}%
            <input type="range" min="0" max="1" step="0.05" value={reverb} onChange={(e) => setReverb(Number(e.target.value))} aria-label="Reverb amount" />
          </label>
        </div>
        <details className="mastering">
          <summary>🎛 Sound shaping: EQ, compressor and presets ({presetNameFor(master)})</summary>
          <div className="row">
            <label className="fx">Preset
              <select value={presetNameFor(master) === 'Custom' ? '' : presetNameFor(master)} onChange={(e) => e.target.value && setMaster(MASTER_PRESETS[e.target.value])}>
                {presetNameFor(master) === 'Custom' && <option value="">Custom</option>}
                {Object.keys(MASTER_PRESETS).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <div className="row fxrow">
            {[['lowDb', 'Bass'], ['midDb', 'Middle'], ['highDb', 'Treble']].map(([k, label]) => (
              <label key={k} className="fx">{label} {master[k] > 0 ? '+' : ''}{master[k]} dB
                <input type="range" min={MASTER_LIMITS.eqDb.min} max={MASTER_LIMITS.eqDb.max} step="1" value={master[k]} onChange={(e) => setMaster((m) => ({ ...m, [k]: Number(e.target.value) }))} aria-label={`${label} tone`} />
              </label>
            ))}
            <label className="fx">Compressor {Math.round(master.comp * 100)}%
              <input type="range" min="0" max="1" step="0.05" value={master.comp} onChange={(e) => setMaster((m) => ({ ...m, comp: Number(e.target.value) }))} aria-label="Compressor amount" />
            </label>
          </div>
        </details>
        <p className="muted">Tap a square to start its loop on the next bar. Tap it again to stop. The arrows under the grid start a whole column together. Tap an empty square to pick a loop for it.</p>
      </section>

      <div className="gridwrap" role="group" aria-label="Loop grid">
        <div className="loopgrid" style={{ gridTemplateColumns: `4.2rem repeat(${LOOP_COLS}, 4.4rem)` }}>
          {LOOP_ROWS.map((row, r) => (
            <div className="looprow" key={row.id} style={{ display: 'contents' }}>
              <button className="rowhead morebtn" onClick={() => openMore(r)} aria-label={`${row.label}: more sounds`}><span className="icon" aria-hidden="true">{row.icon}</span><span>{row.label}</span><span className="muted small">More ▾</span></button>
              {columns.map((c) => {
                const cell = grid[r][c];
                const st = cell ? cellState(active, queued, r, c) : 'empty';
                return (
                  <button
                    key={c}
                    className={`loopcell ${row.id} ${st}`}
                    onClick={() => tapCell(r, c)}
                    onContextMenu={(e) => { e.preventDefault(); if (cell) clearCell(r, c); }}
                    aria-label={cell ? `${row.label}, ${cell.name}, ${st === 'idle' ? 'stopped' : st}` : `${row.label}, empty square ${c + 1}. Choose a loop.`}
                  >
                    {cell ? <><Mini rowId={row.id} data={cell.data} /><span className="cname">{cell.name}</span></> : <span className="plus" aria-hidden="true">+</span>}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="rowhead scenehead"><span>Start all</span></div>
          {columns.map((c) => (
            <button key={c} className="scene" onClick={() => launchColumn(c)} aria-label={`Start column ${c + 1}`}>▲</button>
          ))}
        </div>
      </div>

      {picker && (
        <section className="card" role="dialog" aria-label="Choose a loop">
          <h2>{LOOP_ROWS[picker.row].label}: choose a loop</h2>
          <p className="muted">It goes in square {picker.col + 1}{grid[picker.row][picker.col] ? ' (swaps the loop there)' : ''}.</p>
          <div className="row">
            {libraryFor(LOOP_ROWS[picker.row].id).map((loop) => (
              <button key={loop.name} className="ghost" onClick={() => choose(loop)}>{loop.name}</button>
            ))}
            <button className="ghost" onClick={() => setPicker(null)}>Cancel</button>
          </div>
        </section>
      )}

      <section className="card">
        <div className="row">
          <button className="ghost" onClick={() => onOpenEditor(current, bpm, keyIndex)}>✏️ Edit the notes (step editor)</button>
          <button className="ghost" onClick={saveWav} disabled={!!busy || !anything}>Save as WAV (8 bars)</button>
        </div>
        <p className="muted">Press and hold (or right-click) a loop to remove it from its square.</p>
        {busy && <p className="muted" role="status">{busy}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
