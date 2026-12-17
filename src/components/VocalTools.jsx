import { useEffect, useRef, useState } from 'react';
import { NOISE_KINDS, LOOP_MAX_SECONDS, clampVolume, noiseSamples, spectrumBars, scopeWindow } from '../lib/toolsMath.js';

// Extra Vocal Room tools: spectrum analyzer, oscilloscope, noise generator, background loop.
// All off by default. The analyzer and scope only read the mic analyser; noise and loop use their own audio context,
// so nothing here touches the vocal effects chain.
export default function VocalTools({ getEngine, live }) {
  const specRef = useRef(null); const scopeRef = useRef(null);
  const toolCtx = useRef(null); const noise = useRef(null); const loop = useRef(null);
  const [spec, setSpec] = useState(false); const [scope, setScope] = useState(false);
  const [noiseOn, setNoiseOn] = useState(false); const [noiseKind, setNoiseKind] = useState('pink'); const [noiseVol, setNoiseVol] = useState(0.2);
  const [loopName, setLoopName] = useState(''); const [loopOn, setLoopOn] = useState(false); const [loopVol, setLoopVol] = useState(0.5);
  const [error, setError] = useState('');

  const ctx = () => {
    if (!toolCtx.current) toolCtx.current = new (window.AudioContext || window.webkitAudioContext)();
    if (toolCtx.current.state === 'suspended') toolCtx.current.resume();
    return toolCtx.current;
  };

  // Drawing: one animation loop while either picture is on and the mic is live.
  useEffect(() => {
    if (!live || (!spec && !scope)) return undefined;
    let raf; let freq = null; let wave = null;
    const draw = () => {
      const an = getEngine()?.nodes?.analyser; const sr = getEngine()?.ctx?.sampleRate;
      if (an && sr) {
        if (spec && specRef.current) {
          freq = freq?.length === an.frequencyBinCount ? freq : new Float32Array(an.frequencyBinCount);
          an.getFloatFrequencyData(freq);
          const c = specRef.current, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
          const bars = spectrumBars(freq, sr, 32); const w = c.width / bars.length;
          g.fillStyle = '#e0a43b'; bars.forEach((v, i) => g.fillRect(i * w + 1, c.height * (1 - v), w - 2, c.height * v));
        }
        if (scope && scopeRef.current) {
          wave = wave?.length === an.fftSize ? wave : new Float32Array(an.fftSize);
          an.getFloatTimeDomainData(wave);
          const pts = scopeWindow(wave, 800); const c = scopeRef.current, g = c.getContext('2d');
          g.clearRect(0, 0, c.width, c.height); g.strokeStyle = '#e0a43b'; g.lineWidth = 2; g.beginPath();
          pts.forEach((v, i) => { const x = (i / (pts.length - 1 || 1)) * c.width, y = c.height / 2 - v * c.height * 0.45; i ? g.lineTo(x, y) : g.moveTo(x, y); });
          g.stroke();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [live, spec, scope, getEngine]);

  function stopNoise() { try { noise.current?.src.stop(); noise.current?.gain.disconnect(); } catch { /* already stopped */ } noise.current = null; }
  function startNoise(kind, vol) {
    stopNoise(); const c = ctx();
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); buf.copyToChannel(noiseSamples(kind, buf.length), 0);
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const gain = c.createGain(); gain.gain.value = clampVolume(vol) * 0.5;
    src.connect(gain); gain.connect(c.destination); src.start(); noise.current = { src, gain };
  }
  function toggleNoise() { if (noiseOn) { stopNoise(); setNoiseOn(false); } else { startNoise(noiseKind, noiseVol); setNoiseOn(true); } }
  function changeKind(k) { setNoiseKind(k); if (noiseOn) startNoise(k, noiseVol); }
  function changeNoiseVol(v) { setNoiseVol(v); if (noise.current) noise.current.gain.gain.value = clampVolume(v) * 0.5; }

  function stopLoop() { try { loop.current?.src?.stop(); loop.current?.src?.disconnect(); } catch { /* already stopped */ } if (loop.current) loop.current.src = null; setLoopOn(false); }
  async function pickLoop(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setError(''); stopLoop();
    try {
      const buffer = await ctx().decodeAudioData(await f.arrayBuffer());
      if (buffer.duration > LOOP_MAX_SECONDS) throw new Error('Please use a clip under 10 minutes.');
      const gain = loop.current?.gain ?? ctx().createGain(); gain.gain.value = clampVolume(loopVol); gain.connect(ctx().destination);
      loop.current = { buffer, gain, src: null }; setLoopName(f.name);
    } catch (err) { setError(err?.message || 'Could not read that audio file.'); }
  }
  function toggleLoop() {
    if (loopOn) { stopLoop(); return; }
    const l = loop.current; if (!l) return;
    const src = ctx().createBufferSource(); src.buffer = l.buffer; src.loop = true; src.connect(l.gain); src.start(); l.src = src; setLoopOn(true);
  }
  function changeLoopVol(v) { setLoopVol(v); if (loop.current) loop.current.gain.gain.value = clampVolume(v); }

  useEffect(() => () => { stopNoise(); try { loop.current?.src?.stop(); } catch { /* ignore */ } toolCtx.current?.close?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <details className="card vtools">
      <summary>🛠 Tools: analyzer, scope, noise, background loop</summary>
      <div className="vt-row">
        <button aria-pressed={spec} className={spec ? 'on' : ''} onClick={() => setSpec((s) => !s)}>📊 Spectrum analyzer</button>
        <button aria-pressed={scope} className={scope ? 'on' : ''} onClick={() => setScope((s) => !s)}>〰 Oscilloscope</button>
      </div>
      {(spec || scope) && !live && <p className="muted">Turn on the microphone to see these.</p>}
      {spec && <canvas ref={specRef} width="480" height="120" className="vt-canvas" role="img" aria-label="Spectrum analyzer: loudness by pitch" />}
      {scope && <canvas ref={scopeRef} width="480" height="120" className="vt-canvas" role="img" aria-label="Oscilloscope: your sound wave" />}

      <h3>Noise generator</h3>
      <div className="vt-row">
        <select aria-label="Noise type" value={noiseKind} onChange={(e) => changeKind(e.target.value)}>{Object.entries(NOISE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button aria-pressed={noiseOn} className={noiseOn ? 'on' : ''} onClick={toggleNoise}>{noiseOn ? '■ Stop noise' : '▶ Play noise'}</button>
      </div>
      <label className="vt-vol">Volume <input type="range" min="0" max="1" step="0.05" value={noiseVol} aria-label="Noise volume" onChange={(e) => changeNoiseVol(Number(e.target.value))} /></label>

      <h3>Background loop</h3>
      <p className="muted">Play a beat or any audio file on repeat while you sing. Use headphones so the mic does not hear it.</p>
      <div className="vt-row">
        <input type="file" accept="audio/*" onChange={pickLoop} aria-label="Choose a loop" />
        <button disabled={!loopName} aria-pressed={loopOn} className={loopOn ? 'on' : ''} onClick={toggleLoop}>{loopOn ? '■ Stop loop' : '▶ Play loop'}</button>
      </div>
      {loopName && <p className="muted">Loop: {loopName}</p>}
      <label className="vt-vol">Volume <input type="range" min="0" max="1" step="0.05" value={loopVol} aria-label="Loop volume" onChange={(e) => changeLoopVol(Number(e.target.value))} /></label>
      {error && <p className="error" role="alert">{error}</p>}
    </details>
  );
}
