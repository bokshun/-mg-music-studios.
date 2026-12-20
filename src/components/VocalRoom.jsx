import { useCallback, useEffect, useRef, useState } from 'react';
import { VocalEngine, blobToWav, enumerateInputs } from '../lib/vocalEngine.js';
import { FX_DEFAULTS, FX_RANGES, PRESETS, formatTime } from '../lib/fxMath.js';
import { KEYS, SCALES, TUNE_DEFAULTS, TUNE_RANGES, freqToMidi, noteName, scalePitchClasses } from '../lib/pitchMath.js';
import { analyzeTake, tuneSamples } from '../lib/tuneTake.js';
import { decodeBlobMono, samplesToWavBlob } from '../lib/tuneAudio.js';
import SingAlong from './SingAlong.jsx';
import LivePitch from './LivePitch.jsx';
import CountIn from './CountIn.jsx';
import WarmUp from './WarmUp.jsx';
import TakeCompare from './TakeCompare.jsx';
import VocalRack from './VocalRack.jsx';
import VocalTools from './VocalTools.jsx';

const GROUPS = [
  { title: 'Input', keys: ['inputGainDb', 'lowCutHz'] },
  { title: 'Tone', keys: ['warmthDb', 'presenceDb', 'airDb'] },
  { title: 'Dynamics', keys: ['compAmount'] },
  { title: 'Echo', keys: ['delayMix', 'delayMs', 'delayFeedback'] },
  { title: 'Reverb', keys: ['reverbMix', 'reverbSeconds'] },
  { title: 'Output', keys: ['outputDb'] },
];

const MIC_KEY = 'mg-vocal-mic';
const loadMic = () => { try { return localStorage.getItem(MIC_KEY) || ''; } catch { return ''; } };
const saveMic = (id) => { try { localStorage.setItem(MIC_KEY, id); } catch { /* storage unavailable: just forget it */ } };

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Pitch contour of a take: grey = original, green = corrected, faint lines = notes of the chosen key and scale.
function PitchTrace({ before, after, tune }) {
  const W = 600; const H = 160;
  const pts = (track) => {
    const out = [];
    for (let i = 0; i < track.freq.length; i++) if (track.freq[i] > 0) out.push([i, freqToMidi(track.freq[i])]);
    return out;
  };
  const a = pts(before); const b = after ? pts(after) : [];
  const all = [...a, ...b].map((p) => p[1]);
  if (!all.length) return <p className="muted">No clear singing was detected in this take, so there is nothing to tune. Try recording closer to the mic.</p>;
  const lo = Math.floor(Math.min(...all)) - 1; const hi = Math.ceil(Math.max(...all)) + 1;
  const n = before.freq.length;
  const x = (i) => (i / Math.max(1, n - 1)) * W;
  const y = (m) => H - ((m - lo) / Math.max(1, hi - lo)) * H;
  const allowed = scalePitchClasses(tune.key, tune.scale);
  const lines = [];
  for (let m = lo; m <= hi; m++) if (allowed.has(((m % 12) + 12) % 12)) lines.push(m);
  // Break the line wherever the voice drops out, instead of joining across silence.
  const path = (list) => {
    let d = ''; let prev = -10;
    for (const [i, m] of list) { d += `${i - prev > 2 ? 'M' : 'L'}${x(i).toFixed(1)},${y(m).toFixed(1)}`; prev = i; }
    return d;
  };
  return (
    <svg className="trace" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pitch before and after tuning">
      {lines.map((m) => <g key={m}><line x1="0" x2={W} y1={y(m)} y2={y(m)} stroke="currentColor" opacity="0.18" /><text x="2" y={y(m) - 2} fontSize="9" fill="currentColor" opacity="0.6">{noteName(m)}</text></g>)}
      <path d={path(a)} fill="none" stroke="#8a8f98" strokeWidth="1.6" />
      {b.length > 0 && <path d={path(b)} fill="none" stroke="#3ecf8e" strokeWidth="1.6" />}
    </svg>
  );
}

export default function VocalRoom({ onBack }) {
  const engine = useRef(null);
  const [state, setState] = useState('off'); // off | starting | live | error
  const [error, setError] = useState('');
  const [fx, setFx] = useState(FX_DEFAULTS);
  const [preset, setPreset] = useState('');
  const [monitor, setMonitor] = useState(false);
  const [level, setLevel] = useState(-120);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [takes, setTakes] = useState([]);
  const takesRef = useRef([]);
  takesRef.current = takes;
  const [tune, setTune] = useState(TUNE_DEFAULTS);
  const decoded = useRef(new Map()); // take id -> { samples, sampleRate, analysis }
  const singRef = useRef(null); // the Sing along card: starts and stops the practice song with Record
  const singInfo = useRef(null);
  const countRef = useRef(null); // count-in and click
  const [counting, setCounting] = useState(false);
  const [warmTarget, setWarmTarget] = useState(null); // note the warm-up is playing, used as the Live note target
  const getEngine = useCallback(() => engine.current, []);
  const supported = VocalEngine.isSupported();
  const [inputs, setInputs] = useState([]);
  const [micId, setMicId] = useState(loadMic);
  const [micName, setMicName] = useState('');
  const [silent, setSilent] = useState(false);
  const refreshInputs = useCallback(async () => setInputs(await enumerateInputs()), []);

  // Keep the mic list current, including when something is plugged in or unplugged.
  useEffect(() => {
    refreshInputs();
    const md = globalThis.navigator?.mediaDevices;
    md?.addEventListener?.('devicechange', refreshInputs);
    return () => md?.removeEventListener?.('devicechange', refreshInputs);
  }, [refreshInputs]);

  const turnOn = useCallback(async (idOverride) => {
    const wanted = typeof idOverride === 'string' ? idOverride : micId;
    setState('starting'); setError(''); setSilent(false);
    try {
      const e = new VocalEngine();
      await e.start(wanted || undefined);
      e.setSettings(fx);
      engine.current = e;
      setMicName(e.deviceLabel);
      if (e.fellBack) { setMicId(''); saveMic(''); setError('The microphone you picked was not found, so the default one is being used.'); }
      setState('live');
      refreshInputs(); // names appear only once access is granted
    } catch (err) {
      setState('error');
      setError(err?.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it in the browser address bar, then try again.'
        : err?.name === 'NotFoundError' ? 'No microphone was found. Plug one in and try again.'
        : err?.message || 'Could not start the microphone.');
    }
  }, [fx, micId, refreshInputs]);

  const pickMic = async (id) => {
    setMicId(id); saveMic(id);
    if (state === 'live' && !recording) { await turnOff(); await turnOn(id); }
  };

  const turnOff = useCallback(async () => {
    countRef.current?.cancel(); countRef.current?.stopClick();
    const e = engine.current; engine.current = null;
    setMonitor(false); setRecording(false); setLevel(-120);
    if (e) { try { await e.stop(); } catch { /* already closed */ } }
    setState('off');
  }, []);

  // Level meter and recording clock.
  useEffect(() => {
    if (state !== 'live') return undefined;
    let raf; let t0 = null;
    const liveSince = performance.now(); let heard = false;
    const tick = () => {
      const e = engine.current; if (!e) return;
      const peak = e.getInputPeakDb();
      setLevel(peak);
      if (peak > -70) { heard = true; setSilent(false); } // anything above the noise floor counts as sound
      else if (!heard && performance.now() - liveSince > 4000) setSilent(true);
      if (e.isRecording) { t0 ??= performance.now(); setElapsed((performance.now() - t0) / 1000); } else t0 = null;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  // Release the microphone and free take URLs when leaving the room.
  useEffect(() => () => {
    engine.current?.stop().catch(() => {});
    takesRef.current.forEach((t) => { URL.revokeObjectURL(t.wetUrl); URL.revokeObjectURL(t.dryUrl); if (t.tuned) URL.revokeObjectURL(t.tuned.url); });
  }, []);

  const change = (key, value) => {
    const next = { ...fx, [key]: Number(value) };
    setFx(next); setPreset('');
    engine.current?.setSettings(next);
  };
  const applyPreset = (name) => {
    setPreset(name);
    if (!name) return;
    setFx(PRESETS[name]);
    engine.current?.setSettings(PRESETS[name]);
  };
  const toggleMonitor = (on) => { setMonitor(on); engine.current?.setMonitoring(on); };

  const startRec = async () => {
    if (countRef.current?.enabled()) {
      setCounting(true);
      const ok = await countRef.current.run();
      setCounting(false);
      if (!ok || !engine.current) return;
    }
    try { setElapsed(0); engine.current.startRecording(); setRecording(true); singInfo.current = singRef.current?.beforeRecord() ?? null; countRef.current?.startClick(); }
    catch (err) { setError(err.message || 'Could not start recording.'); }
  };
  const stopRec = async () => {
    setRecording(false);
    countRef.current?.stopClick();
    singRef.current?.afterRecord();
    const song = singInfo.current; singInfo.current = null;
    try {
      const take = await engine.current.stopRecording();
      if (take) {
        setTakes((list) => [{ ...take, song, id: crypto.randomUUID(), name: `Take ${list.length + 1}`,
          wetUrl: URL.createObjectURL(take.wetBlob), dryUrl: URL.createObjectURL(take.dryBlob) }, ...list]);
      }
    } catch (err) { setError(err.message || 'Recording failed.'); }
  };
  const removeTake = (id) => setTakes((list) => {
    const t = list.find((x) => x.id === id);
    if (t) { URL.revokeObjectURL(t.wetUrl); URL.revokeObjectURL(t.dryUrl); if (t.tuned) URL.revokeObjectURL(t.tuned.url); }
    decoded.current.delete(id);
    return list.filter((x) => x.id !== id);
  });

  // Pitch correction works on the ORIGINAL (no effects) take, so the effects never confuse the pitch detector.
  const getDecoded = async (take) => {
    let d = decoded.current.get(take.id);
    if (!d) {
      const { samples, sampleRate } = await decodeBlobMono(take.dryBlob);
      d = { samples, sampleRate, analysis: analyzeTake(samples, sampleRate) };
      decoded.current.set(take.id, d);
    }
    return d;
  };
  const patchTake = (id, patch) => setTakes((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const tuneTake = async (take) => {
    patchTake(take.id, { tuning: true });
    setError('');
    try {
      await new Promise((r) => setTimeout(r, 30)); // let the "Tuning…" label paint before the heavy work starts
      const d = await getDecoded(take);
      const r = tuneSamples(d.samples, d.sampleRate, tune, d.analysis);
      const blob = samplesToWavBlob(r.samples, d.sampleRate);
      setTakes((list) => list.map((t) => {
        if (t.id !== take.id) return t;
        if (t.tuned) URL.revokeObjectURL(t.tuned.url);
        return { ...t, tuning: false, tuned: { blob, url: URL.createObjectURL(blob), settings: r.settings, before: r.before, after: r.after, beforeTrack: r.track, afterTrack: r.afterTrack } };
      }));
    } catch (err) {
      patchTake(take.id, { tuning: false });
      setError(`Could not tune this take: ${err.message || err}`);
    }
  };
  const suggestKey = async (take) => {
    setError('');
    try {
      const d = await getDecoded(take);
      const g = d.analysis.guess;
      if (!g) { setError('Could not hear enough singing in this take to suggest a key.'); return; }
      setTune((t) => ({ ...t, key: g.key, scale: g.scale }));
    } catch (err) { setError(`Could not analyse this take: ${err.message || err}`); }
  };
  const changeTune = (patch) => setTune((t) => ({ ...t, ...patch }));
  const saveWav = async (take, which) => {
    try { download(await blobToWav(which === 'dry' ? take.dryBlob : take.wetBlob), `${take.name}-${which === 'dry' ? 'original' : 'with-effects'}.wav`); }
    catch (err) { setError(`Could not convert to WAV: ${err.message || err}`); }
  };

  const clipping = level > -1;
  const meterPct = Math.max(0, Math.min(100, ((level + 60) / 60) * 100));

  return (
    <div className="lobby vocal">
      <header className="bar">
        <div>
          <p className="eyebrow">Marianas Grown Productions</p>
          <h1>Vocal Practice Room</h1>
        </div>
        <button className="ghost" onClick={async () => { await turnOff(); onBack(); }}>← Studio Lobby</button>
      </header>

      {!supported && <p className="error" role="alert">This browser does not support microphone recording. Use a current Chrome, Edge, Firefox or Safari.</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <section className="card" aria-label="Microphone">
        {inputs.length > 0 && (
          <label className="micpick"><span>Microphone{state === 'live' && micName ? ` (using: ${micName})` : ''}</span>
            <select value={micId} disabled={recording || state === 'starting'} onChange={(e) => pickMic(e.target.value)}>
              <option value="">Default microphone</option>
              {inputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
            </select>
          </label>
        )}
        {state !== 'live' ? (
          <div className="row">
            <p className="muted">Turn the microphone on to hear and record your voice with effects. <strong>Use headphones</strong> so the speakers don't feed back into the mic.</p>
            <button className="primary" disabled={!supported || state === 'starting'} onClick={() => turnOn()}>{state === 'starting' ? 'Starting…' : '🎤 Turn on microphone'}</button>
          </div>
        ) : (
          <div className="vocal-live">
            {silent && <p className="error" role="alert">No sound is coming from this microphone. Pick a different one below, check it is plugged in and not muted, then try speaking again.</p>}
            <div className="row">
              <div className="meter" role="meter" aria-label="Mic level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(level)}>
                <div className={clipping ? 'meter-fill clip' : 'meter-fill'} style={{ width: `${meterPct}%` }} />
              </div>
              <span className={clipping ? 'error' : 'muted'}>{clipping ? 'Too loud, lower Mic level' : `${Math.round(level)} dB`}</span>
            </div>
            <label className="toggle">
              <input type="checkbox" checked={monitor} onChange={(e) => toggleMonitor(e.target.checked)} />
              Hear myself with effects (headphones only)
            </label>
            <div className="row">
              {!recording
                ? <button className="primary" disabled={counting} onClick={startRec}>{counting ? 'Counting in…' : '● Record'}</button>
                : <button className="primary rec" onClick={stopRec}>■ Stop ({formatTime(elapsed)})</button>}
              <button className="ghost" disabled={recording} onClick={turnOff}>Turn off microphone</button>
            </div>
          </div>
        )}
      </section>

      {state === 'live' && <LivePitch getEngine={getEngine} tune={tune} targetMidi={warmTarget} />}
      <CountIn ref={countRef} />
      <SingAlong ref={singRef} recording={recording} />

      <section className="card fx" aria-label="Effects">
        <div className="row">
          <h2>Effects</h2>
          <label>Preset
            <select value={preset} onChange={(e) => applyPreset(e.target.value)}>
              <option value="">Custom</option>
              {Object.keys(PRESETS).map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </div>
        <div className="fx-grid">
          {GROUPS.map((g) => (
            <fieldset key={g.title}>
              <legend>{g.title}</legend>
              {g.keys.map((k) => {
                const r = FX_RANGES[k];
                return (
                  <label key={k}>
                    <span>{r.label}: <strong>{fx[k]}{r.unit && ` ${r.unit}`}</strong></span>
                    <input type="range" min={r.min} max={r.max} step={r.step} value={fx[k]} onChange={(e) => change(k, e.target.value)} />
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
      </section>

      <VocalRack getEngine={getEngine} live={state === 'live'} />
      <VocalTools getEngine={getEngine} live={state === 'live'} />

      <section className="card fx" aria-label="Pitch correction">
        <h2>Pitch correction</h2>
        <p className="muted">Pick the key and scale of your song, then press <strong>Tune</strong> on any take below. Tuning works on the original (no effects) recording and makes a new corrected copy; your take is never changed. Not sure of the key? Press <strong>Suggest key</strong> on a take and the room will listen and guess.</p>
        <div className="fx-grid">
          <fieldset>
            <legend>Key and scale</legend>
            <label><span>Key</span>
              <select value={tune.key} onChange={(e) => changeTune({ key: e.target.value })}>{KEYS.map((k) => <option key={k}>{k}</option>)}</select>
            </label>
            <label><span>Scale</span>
              <select value={tune.scale} onChange={(e) => changeTune({ scale: e.target.value })}>{Object.keys(SCALES).map((k) => <option key={k}>{k}</option>)}</select>
            </label>
          </fieldset>
          <fieldset>
            <legend>How hard to correct</legend>
            {Object.entries(TUNE_RANGES).map(([k, r]) => (
              <label key={k}>
                <span>{r.label}: <strong>{tune[k]}{r.unit && ` ${r.unit}`}</strong></span>
                <input type="range" min={r.min} max={r.max} step={r.step} value={tune[k]} onChange={(e) => changeTune({ [k]: Number(e.target.value) })} />
              </label>
            ))}
          </fieldset>
        </div>
        <p className="muted">Gentle and natural: strength 0.6 to 0.8 with retune speed 80 to 200 ms. Hard "robot" effect: strength 1 with retune speed 0. Corrected copies are dry (no echo or reverb yet) and mono.</p>
      </section>

      <WarmUp tune={tune} onTarget={setWarmTarget} />

      <section aria-label="Takes">
        <h3>Takes</h3>
        <p className="muted">Takes stay in this browser tab only. They are not uploaded and disappear when you close or reload the page, so download the ones you want to keep.</p>
        {takes.length === 0 && <p className="muted">No takes yet. Turn on the microphone and press Record.</p>}
        <TakeCompare takes={takes} />
        <ul className="tracks">
          {takes.map((t) => (
            <li key={t.id} className="card take">
              <div className="row"><strong>{t.name}</strong><span className="muted">{formatTime(t.seconds)} · {new Date(t.createdAt).toLocaleTimeString()}</span></div>
              {t.song && <p className="muted">Sung along to {t.song.name}{t.song.offset > 0.5 ? ` (from ${formatTime(t.song.offset)})` : ''}</p>}
              <label>With effects<audio controls src={t.wetUrl} /></label>
              <label>Original (no effects)<audio controls src={t.dryUrl} /></label>
              <div className="row">
                <button className="primary" disabled={t.tuning} onClick={() => tuneTake(t)}>{t.tuning ? 'Tuning…' : t.tuned ? '♪ Tune again' : '♪ Tune'}</button>
                <button className="ghost" disabled={t.tuning} onClick={() => suggestKey(t)}>Suggest key</button>
              </div>
              {t.tuned && (
                <div className="tuned">
                  <label>Tuned ({t.tuned.settings.key} {t.tuned.settings.scale}, strength {t.tuned.settings.strength}, {t.tuned.settings.retuneMs} ms)<audio controls src={t.tuned.url} /></label>
                  {t.tuned.before.meanCentsOff === null
                    ? null
                    : <p className="muted">Average distance from the nearest note: <strong>{Math.round(t.tuned.before.meanCentsOff)} cents before</strong>, <strong>{t.tuned.after.meanCentsOff === null ? '?' : Math.round(t.tuned.after.meanCentsOff)} cents after</strong> (100 cents = one semitone).</p>}
                  <PitchTrace before={t.tuned.beforeTrack} after={t.tuned.afterTrack} tune={t.tuned.settings} />
                  <p className="muted">Grey = how you sang. Green = after tuning. Faint lines = notes in the key.</p>
                  <div className="row"><button className="ghost" onClick={() => download(t.tuned.blob, `${t.name}-tuned.wav`)}>Download WAV (tuned)</button></div>
                </div>
              )}
              <div className="row">
                <button className="ghost" onClick={() => saveWav(t, 'wet')}>Download WAV (effects)</button>
                <button className="ghost" onClick={() => saveWav(t, 'dry')}>Download WAV (original)</button>
                <button className="ghost" onClick={() => removeTake(t.id)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
