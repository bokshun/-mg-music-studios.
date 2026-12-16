import { useEffect, useRef, useState } from 'react';
import { encodeWav } from '../lib/fxMath.js';
import { makeMasterChain } from '../lib/masterChain.js';
import { MASTER_PRESETS, MASTER_LIMITS, presetNameFor, peakGain, peakOf, rmsDb, checkMasterLength, masterFileName } from '../lib/masterMath.js';


function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const dbText = (v) => (Number.isFinite(v) ? `${v.toFixed(1)} dB` : 'silent');

// Master a finished song: tone controls, compressor, a safety limiter and a loudness lift. Runs on this device.
export default function MasterRoom({ onBack, onSendToMix }) {
  const [file, setFile] = useState(null);
  const [song, setSong] = useState(null); // { buffer, origUrl }
  const [master, setMaster] = useState(MASTER_PRESETS.Clean);
  const [louder, setLouder] = useState(true);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setError(''); setResult(null); setSong(null); setFile(f); setBusy('Opening the song…');
    await new Promise((r) => setTimeout(r, 30));
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    try {
      const buffer = await ctx.decodeAudioData(await f.arrayBuffer());
      const problem = checkMasterLength(buffer.duration);
      if (problem) { setError(problem); setFile(null); }
      else { const origUrl = URL.createObjectURL(f); urls.current.push(origUrl); setSong({ buffer, origUrl }); }
    } catch (err) { setError(`Could not open that file. ${err?.message || ''}`.trim()); setFile(null); }
    try { await ctx.close(); } catch { /* already closed */ }
    setBusy('');
  }

  async function run() {
    if (!song) return;
    setError(''); setBusy('Mastering…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const { buffer } = song;
      const off = new OfflineAudioContext(2, buffer.length, buffer.sampleRate);
      const chain = makeMasterChain(off, off.destination); chain.apply(master);
      const src = off.createBufferSource(); src.buffer = buffer; src.connect(chain.input); src.start(0);
      const out = await off.startRendering();
      const channels = [out.getChannelData(0), out.getChannelData(1)];
      if (louder) {
        const g = peakGain(peakOf(channels));
        for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i] *= g;
      }
      const blob = new Blob([encodeWav(channels, out.sampleRate)], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob); urls.current.push(url);
      const before = [buffer.getChannelData(0), buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0)];
      setResult({ blob, url, channels, rate: out.sampleRate, beforeDb: rmsDb(before), afterDb: rmsDb(channels), peakBefore: peakOf(before), peakAfter: peakOf(channels) });
    } catch (err) { setError(`Could not master this song: ${err?.message || err}`); }
    setBusy('');
  }

  const preset = presetNameFor(master);
  const name = `${String(file?.name || 'Song').replace(/\.[^.]+$/, '')} - mastered`;

  return (
    <div className="masterroom">
      <header className="top"><button className="ghost" onClick={onBack}>← Lobby</button><h1>🎛 Master a song</h1></header>
      <section className="card">
        <p className="muted">Pick a finished song. The room shapes the tone, evens out the loudness and keeps the peaks from clipping. It runs on this device and nothing is uploaded.</p>
        <label className="filebtn">Choose a song
          <input type="file" accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.flac" onChange={pick} />
        </label>
        {file && <p className="muted">{file.name}</p>}
        {busy && <p className="muted" role="status">{busy}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {song && (
        <section className="card fx" aria-label="Mastering settings">
          <h2>Sound</h2>
          <label className="fx">Preset
            <select value={preset === 'Custom' ? '' : preset} onChange={(e) => e.target.value && setMaster(MASTER_PRESETS[e.target.value])}>
              {preset === 'Custom' && <option value="">Custom</option>}
              {Object.keys(MASTER_PRESETS).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <div className="fx-grid">
            {[['lowDb', 'Bass'], ['midDb', 'Middle'], ['highDb', 'Treble']].map(([k, label]) => (
              <label key={k}><span>{label}: <strong>{master[k] > 0 ? '+' : ''}{master[k]} dB</strong></span>
                <input type="range" min={MASTER_LIMITS.eqDb.min} max={MASTER_LIMITS.eqDb.max} step="1" value={master[k]} onChange={(e) => setMaster((m) => ({ ...m, [k]: Number(e.target.value) }))} />
              </label>
            ))}
            <label><span>Compressor: <strong>{Math.round(master.comp * 100)}%</strong></span>
              <input type="range" min="0" max="1" step="0.05" value={master.comp} onChange={(e) => setMaster((m) => ({ ...m, comp: Number(e.target.value) }))} />
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={louder} onChange={(e) => setLouder(e.target.checked)} /> Make it as loud as it can be without clipping</label>
          <label>Original<audio controls src={song.origUrl} /></label>
          <div className="row"><button className="primary" disabled={!!busy} onClick={run}>{result ? '🎛 Master again' : '🎛 Master it'}</button></div>
        </section>
      )}

      {result && (
        <section className="card" aria-label="Mastered result">
          <h2>Mastered copy</h2>
          <p className="muted">Average loudness: {dbText(result.beforeDb)} before, {dbText(result.afterDb)} after. Loudest peak: {result.peakBefore.toFixed(2)} before, {result.peakAfter.toFixed(2)} after (1.00 is the limit).</p>
          <label>{name}<audio controls src={result.url} /></label>
          <div className="row">
            <button className="ghost" onClick={() => download(result.blob, masterFileName(name))}>Save as WAV</button>
            {onSendToMix && <button className="primary" onClick={() => onSendToMix([{ name, left: result.channels[0], right: result.channels[1] }])}>🎚 Send to the Mixing Room</button>}
          </div>
        </section>
      )}
    </div>
  );
}
