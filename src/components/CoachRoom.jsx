import { useEffect, useRef, useState } from 'react';
import { buildTarget, checkTargetLength } from '../lib/coachTarget.js';
import { liveFrame, displayMidi, coachReport, placeLyrics, takeTrimSeconds, READ_DT, DEFAULT_LATENCY } from '../lib/coachLive.js';
import { parseLyrics, activeLine, lineFill } from '../lib/singAlong.js';
import { toStereo44k, stereoWavBlob } from '../lib/coachTake.js';
import { detectFrameHz, makeSmoother } from '../lib/livePitch.js';
import { noteName } from '../lib/pitchMath.js';
import { formatTime } from '../lib/fxMath.js';

const COLORS = { green: '#5fd38d', yellow: '#f0c94a', red: '#ff8c8c', none: '#6b5f82' };
const LABEL = { green: 'On the note', yellow: 'A little off', red: 'Way off' };
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

function drawRoll(c, target, trace, t) {
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const lo = Math.floor(target.range.lowMidi) - 3, hi = Math.ceil(target.range.highMidi) + 3; const span = Math.max(8, hi - lo);
  const x = (s) => (s / target.duration) * c.width; const y = (m) => c.height - ((m - lo) / span) * c.height;
  g.fillStyle = '#e0a43b'; for (const n of target.notes) g.fillRect(x(n.start), y(n.midi) - 4, Math.max(2, x(n.end) - x(n.start)), 8);
  g.fillStyle = '#a99bc2'; for (const b of target.breaths) { g.beginPath(); g.arc(x(b.at), c.height - 6, 3, 0, Math.PI * 2); g.fill(); }
  for (const p of trace) { g.fillStyle = COLORS[p.grade]; g.fillRect(x(p.t) - 1.5, y(p.m) - 1.5, 3, 3); }
  if (t != null) { g.fillStyle = '#f3eefb'; g.fillRect(x(t), 0, 2, c.height); }
}

// Sing Coach: load the original singer's vocal (and the music without the singer), sing along in headphones,
// and see green, yellow or red on every note live. Stars and tips for each phrase at the end.
// Everything runs on this device; nothing is uploaded.
export default function CoachRoom({ onBack, onSendToMix, incoming = null }) {
  const canvasRef = useRef(null); const ctxRef = useRef(null); const run = useRef(null);
  const [vocalName, setVocalName] = useState(''); const [target, setTarget] = useState(null);
  const [buffers, setBuffers] = useState({ vocal: null, music: null }); const [musicName, setMusicName] = useState('');
  const [busy, setBusy] = useState(''); const [error, setError] = useState('');
  const [singing, setSinging] = useState(false); const [guide, setGuide] = useState(false);
  const [latencyMs, setLatencyMs] = useState(Math.round(DEFAULT_LATENCY * 1000));
  const [live, setLive] = useState(null); const [report, setReport] = useState(null);
  const [lyricsRaw, setLyricsRaw] = useState(''); const [take, setTake] = useState(null);

  const ctx = () => (ctxRef.current ??= new (window.AudioContext || window.webkitAudioContext)());
  useEffect(() => () => { stopRun(false); ctxRef.current?.close?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A song split in the Mixing Room arrives here with its voice and its music already separated (44.1 kHz stereo).
  useEffect(() => {
    if (!incoming?.vocals) return undefined;
    let live = true; setBusy('Reading the singer…'); setVocalName(`${incoming.name || 'Your song'} (voice)`); setMusicName(`${incoming.name || 'Your song'} (music)`);
    const toBuffer = (s) => { const b = ctx().createBuffer(2, s.left.length, 44100); b.copyToChannel(s.left, 0); b.copyToChannel(s.right, 1); return b; };
    setTimeout(() => {
      if (!live) return;
      try {
        const vocal = toBuffer(incoming.vocals); const music = incoming.instrumental ? toBuffer(incoming.instrumental) : null;
        setTarget(buildTarget(mono(vocal), vocal.sampleRate)); setBuffers({ vocal, music });
      } catch (err) { setError(err?.message || 'Could not read the split song.'); }
      setBusy('');
    }, 30);
    return () => { live = false; };
  }, [incoming]); // eslint-disable-line react-hooks/exhaustive-deps

  async function decode(file) { return ctx().decodeAudioData(await file.arrayBuffer()); }
  const mono = (b) => { const out = new Float32Array(b.length); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / b.numberOfChannels; } return out; };

  async function pickVocal(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setError(''); setTarget(null); setReport(null); setVocalName(f.name); setBusy('Reading the singer…');
    try {
      const buf = await decode(f);
      const problem = checkTargetLength(buf.duration); if (problem) throw new Error(problem);
      await new Promise((r) => setTimeout(r, 30));
      setTarget(buildTarget(mono(buf), buf.sampleRate)); setBuffers((b) => ({ ...b, vocal: buf }));
    } catch (err) { setError(err?.message || 'Could not read that file.'); }
    setBusy('');
  }
  async function pickMusic(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setError(''); setBusy('Reading the music…');
    try { const buf = await decode(f); setBuffers((b) => ({ ...b, music: buf })); setMusicName(f.name); } catch (err) { setError(err?.message || 'Could not read that file.'); }
    setBusy('');
  }

  function stopRun(makeReport) {
    const r = run.current; if (!r) return; run.current = null; cancelAnimationFrame(r.raf);
    for (const s of r.sources) { try { s.stop(); } catch { /* already stopped */ } try { s.disconnect(); } catch { /* ignore */ } }
    if (r.recorder && r.recorder.state !== 'inactive') {
      if (makeReport) r.recorder.onstop = () => finishTake(r);
      r.recorder.stop();
    }
    r.stream.getTracks().forEach((t) => t.stop()); try { r.mic.disconnect(); } catch { /* ignore */ }
    setSinging(false); setLive(null);
    if (makeReport && r.readings.length) setReport(coachReport(r.target, r.readings, { latencySec: latencyMs / 1000 }));
    if (makeReport && !r.readings.length) setError('No voice was heard. Check the microphone and sing a little louder.');
  }

  // Only your voice was recorded. Line it up with the music-only version and get it ready for the Mixing Room.
  async function finishTake(r) {
    try {
      const blob = new Blob(r.chunks, { type: r.recorder.mimeType || 'audio/webm' });
      if (!blob.size) return;
      const voice = await toStereo44k(await decode(blob), takeTrimSeconds(r.t0 - r.rec0, latencyMs / 1000));
      const music = r.musicBuffer ? await toStereo44k(r.musicBuffer, 0) : null;
      setTake((old) => { if (old?.url) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(stereoWavBlob(voice)), voice, music }; });
    } catch (err) { setError(err?.message || 'Could not get your take ready.'); }
  }

  async function start() {
    if (!target?.range || singing) return;
    setError(''); setReport(null); setTake(null);
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); }
    catch (err) { setError(err?.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in your browser settings, then try again.' : err?.message || 'Could not open the microphone.'); return; }
    const c = ctx(); if (c.state === 'suspended') await c.resume();
    const mic = c.createMediaStreamSource(stream); const an = c.createAnalyser(); an.fftSize = 2048; mic.connect(an);
    const sources = []; const t0 = c.currentTime + 0.15;
    let recorder = null; const chunks = []; const rec0 = c.currentTime;
    try { recorder = new MediaRecorder(stream); recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); }; recorder.start(250); } catch { recorder = null; }
    const play = (buffer, vol) => { const s = c.createBufferSource(); s.buffer = buffer; const g = c.createGain(); g.gain.value = vol; s.connect(g); g.connect(c.destination); s.start(t0); sources.push(s); };
    if (buffers.music) play(buffers.music, 1);
    if (guide && buffers.vocal) play(buffers.vocal, 0.5);
    const buf = new Float32Array(an.fftSize); const smooth = makeSmoother(5);
    const state = { target, readings: [], trace: [], stream, mic, sources, raf: 0, lastRead: -1, recorder, chunks, rec0, t0, musicBuffer: buffers.music };
    run.current = state; setSinging(true);
    const tick = () => {
      const t = c.currentTime - t0;
      if (t >= 0) {
        const step = Math.floor(t / READ_DT);
        if (step > state.lastRead) {
          state.lastRead = step; an.getFloatTimeDomainData(buf);
          const hz = smooth(detectFrameHz(buf, c.sampleRate));
          const f = liveFrame(target.notes, t, hz);
          if (hz > 0) state.readings.push({ t, hz });
          if (f.state === 'sing') state.trace.push({ t, m: displayMidi(hz, f.note.midi), grade: f.grade });
          setLive({ ...f, hz, t });
        }
        if (canvasRef.current) drawRoll(canvasRef.current, target, state.trace, t);
        if (t > target.duration + 0.3) { stopRun(true); return; }
      }
      state.raf = requestAnimationFrame(tick);
    };
    state.raf = requestAnimationFrame(tick);
  }

  useEffect(() => { if (!singing && target?.range && canvasRef.current) drawRoll(canvasRef.current, target, [], null); }, [target, singing]);

  const lyricLines = target ? placeLyrics(parseLyrics(lyricsRaw), target) : [];
  const li = live ? activeLine(lyricLines, live.t) : -1;
  const grade = live?.state === 'sing' ? live.grade : 'none';
  return (
    <div className="coachroom">
      <header className="vc-top"><button onClick={() => { stopRun(false); onBack(); }}>← Back</button><h1>🏆 Sing Coach (early)</h1></header>
      <p className="coachtip" role="note">🎧 Please use corded earphones, not Bluetooth. Bluetooth adds delay, so your singing looks late and your recording will not line up with the music.</p>
      <p className="muted">Load the original singer's voice on its own (the vocal from Split a song) and, if you have it, the music without the singer. Put on headphones, press Start and sing. Everything stays on this device.</p>
      <section className="card">
        <label className="vc-file">Original vocal <input type="file" accept="audio/*" onChange={pickVocal} aria-label="Choose the original vocal" disabled={singing} /></label>
        <label className="vc-file">Music without the singer (optional) <input type="file" accept="audio/*" onChange={pickMusic} aria-label="Choose the music without the singer" disabled={singing} /></label>
        {musicName && <p className="muted">Music: {musicName}</p>}
        {busy && <p className="muted" role="status">{busy}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      {target && (
        <section className="card" aria-label="The singer's notes">
          <h2>{vocalName}</h2>
          <p className={target.quality.level === 'good' ? 'muted' : 'error'} role="status">{target.quality.message}</p>
          <ul className="coachstats">
            <li><strong>{target.notes.length}</strong> notes</li><li><strong>{target.breaths.length}</strong> places to breathe</li>
            <li>Range <strong>{target.range ? `${target.range.low} to ${target.range.high}` : '—'}</strong></li><li>Length <strong>{formatTime(target.duration)}</strong></li>
          </ul>
          {target.range && <canvas ref={canvasRef} width="480" height="160" className="vt-canvas" role="img" aria-label="The singer's notes, and your voice as coloured dots" />}
          {target.range && (
            <>
              <div className="coachlive" style={{ borderColor: COLORS[grade] }} aria-live="polite">
                <strong style={{ color: COLORS[grade] }}>{singing ? (live?.state === 'sing' ? LABEL[grade] : live?.state === 'quiet' ? 'Your turn' : live?.state === 'extra' ? 'Rest' : 'Get ready…') : 'Ready'}</strong>
                {singing && live?.note && <span className="muted"> Singer: {noteName(Math.round(live.note.midi))}{live.hz > 0 ? ` · You: ${noteName(Math.round(live.hz > 0 ? 69 + 12 * Math.log2(live.hz / 440) : 0))}` : ''}</span>}
              </div>
              <div className="vc-actions">
                {!singing ? <button className="primary" onClick={start}>🎤 Start</button> : <button className="primary rec" onClick={() => stopRun(true)}>■ Stop</button>}
                <label className="vc-file"><input type="checkbox" checked={guide} disabled={singing} onChange={(e) => setGuide(e.target.checked)} /> Hear the original singer too</label>
              </div>
              {singing && lyricLines.length > 0 && (
                <div className="coachlyrics" aria-live="off">
                  {li >= 0 && <p className="now" style={{ backgroundImage: `linear-gradient(90deg, #e0a43b ${Math.round(lineFill(lyricLines[li], live.t) * 100)}%, #a99bc2 ${Math.round(lineFill(lyricLines[li], live.t) * 100)}%)` }}>{lyricLines[li].text}</p>}
                  {lyricLines[li + 1] && <p className="next muted">{lyricLines[li + 1].text}</p>}
                </div>
              )}
              {!singing && (
                <details><summary>Words (optional)</summary>
                  <textarea rows="5" className="coachwords" value={lyricsRaw} onChange={(e) => setLyricsRaw(e.target.value)} placeholder="Paste the words here, one line per phrase. Timed lyrics (LRC) work too." aria-label="Words of the song" />
                  <p className="muted">{lyricLines.length ? `${lyricLines.length} lines ready.` : 'The words light up as you sing.'}</p>
                </details>
              )}
              <details><summary>Delay adjust</summary>
                <label className="vc-slider"><span>Device delay: <strong>{latencyMs} ms</strong></span><input type="range" min="0" max="500" step="10" value={latencyMs} aria-label="Device delay" onChange={(e) => setLatencyMs(Number(e.target.value))} /></label>
                <p className="muted">Bluetooth headphones add delay, so corded earphones are best. If the coach says you are always late or early, nudge this.</p>
              </details>
            </>
          )}
        </section>
      )}
      {take && (
        <section className="card" aria-label="Your take">
          <h2>Your take (just your voice)</h2>
          <audio src={take.url} controls className="vc-audio" aria-label="Your take" />
          <div className="vc-edit-bar">
            <a className="btnlink" href={take.url} download="my-vocal-take.wav">Save WAV</a>
            {onSendToMix && <button onClick={() => onSendToMix([{ name: 'My vocal take', ...take.voice }, ...(take.music ? [{ name: musicName ? `Music - ${musicName}` : 'Music', ...take.music }] : [])])}>Send to Mixing Room{take.music ? ' (with the music)' : ''}</button>}
          </div>
          <p className="muted">It lines up with the music using the delay setting. If it sounds early or late in the Mixing Room, change Delay adjust and sing again.</p>
        </section>
      )}
      {report && (
        <section className="card" aria-label="Your results">
          <h2>{report.song ? `${stars(report.song.stars)}  ${report.song.green} of ${report.song.total} notes on target` : 'Results'}</h2>
          <ol className="coachlines">
            {report.lines.map((l) => (
              <li key={l.index} style={{ borderLeftColor: COLORS[l.grade] }}>
                <strong>Phrase {l.index + 1}</strong> <span className="muted">({formatTime(l.start)})</span> <span style={{ color: COLORS[l.grade] }}>{stars(l.stars)}</span>
                {l.tips.map((t, i) => <p key={i} className="muted">{t}</p>)}
              </li>
            ))}
          </ol>
          <p className="muted">These cutoffs are first guesses and will be tuned. Sing it again and watch the colours.</p>
        </section>
      )}
    </div>
  );
}
