import { useEffect, useRef, useState } from 'react';
import { KEYS, SCALES, TUNE_RANGES, TUNE_DEFAULTS } from '../lib/pitchMath.js';
import { analyzeTake, tuneSamples } from '../lib/tuneTake.js';
import { decodeBlobMono, samplesToWavBlob } from '../lib/tuneAudio.js';
import { checkTuneLength, tunedName, tunedFileName } from '../lib/tuneFile.js';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Tune a vocal recorded somewhere else (a Suno vocal, a phone memo, a file from a customer).
// Uses the same pitch-correction code as the Vocal Practice Room, which is left exactly as it was.
export default function TuneFile({ onBack, onSendToMix }) {
  const [file, setFile] = useState(null);
  const [data, setData] = useState(null); // { samples, sampleRate, analysis, origUrl }
  const [tune, setTune] = useState(TUNE_DEFAULTS);
  const [result, setResult] = useState(null); // { blob, url, before, after }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setError(''); setResult(null); setData(null); setFile(f); setBusy('Opening the recording…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const { samples, sampleRate } = await decodeBlobMono(f);
      const problem = checkTuneLength(samples.length / sampleRate);
      if (problem) { setError(problem); setFile(null); setBusy(''); return; }
      setBusy('Listening for the notes…');
      await new Promise((r) => setTimeout(r, 30));
      const analysis = analyzeTake(samples, sampleRate);
      const origUrl = URL.createObjectURL(f); urls.current.push(origUrl);
      setData({ samples, sampleRate, analysis, origUrl });
      if (analysis.guess) setTune((t) => ({ ...t, key: analysis.guess.key, scale: analysis.guess.scale }));
    } catch (err) { setError(`Could not open that file. ${err?.message || ''}`.trim()); setFile(null); }
    setBusy('');
  }

  async function run() {
    if (!data) return;
    setError(''); setBusy('Tuning…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const r = tuneSamples(data.samples, data.sampleRate, tune, data.analysis);
      const blob = samplesToWavBlob(r.samples, data.sampleRate);
      const url = URL.createObjectURL(blob); urls.current.push(url);
      setResult({ blob, url, samples: r.samples, before: r.before, after: r.after });
    } catch (err) { setError(`Could not tune this recording: ${err?.message || err}`); }
    setBusy('');
  }

  const name = tunedName(file?.name);
  const cents = (v) => (typeof v?.meanCentsOff === 'number' ? `${Math.round(v.meanCentsOff)} cents` : 'no clear singing');

  return (
    <div className="tunefile">
      <header className="top"><button className="ghost" onClick={onBack}>← Lobby</button><h1>🎯 Tune a vocal</h1></header>
      <section className="card">
        <p className="muted">Pick a recording of one voice (singing only, no music). Pitch correction runs on this device and your file is never uploaded. It works best on a clean, dry vocal.</p>
        <label className="filebtn">Choose a recording
          <input type="file" accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.flac" onChange={pick} />
        </label>
        {file && <p className="muted">{file.name}</p>}
        {busy && <p className="muted" role="status">{busy}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {data && (
        <section className="card fx" aria-label="Pitch correction">
          <h2>Pitch correction</h2>
          <p className="muted">{data.analysis.guess ? `It sounds like ${data.analysis.guess.key} ${data.analysis.guess.scale}, so those are filled in. Change them if your song is in another key.` : 'It could not hear enough singing to guess the key. Pick the key of your song.'}</p>
          <div className="fx-grid">
            <fieldset>
              <legend>Key and scale</legend>
              <label><span>Key</span><select value={tune.key} onChange={(e) => setTune((t) => ({ ...t, key: e.target.value }))}>{KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>
              <label><span>Scale</span><select value={tune.scale} onChange={(e) => setTune((t) => ({ ...t, scale: e.target.value }))}>{Object.keys(SCALES).map((k) => <option key={k}>{k}</option>)}</select></label>
            </fieldset>
            <fieldset>
              <legend>How hard to correct</legend>
              {Object.entries(TUNE_RANGES).map(([k, r]) => (
                <label key={k}><span>{r.label}: <strong>{tune[k]}{r.unit && ` ${r.unit}`}</strong></span>
                  <input type="range" min={r.min} max={r.max} step={r.step} value={tune[k]} onChange={(e) => setTune((t) => ({ ...t, [k]: Number(e.target.value) }))} />
                </label>
              ))}
            </fieldset>
          </div>
          <p className="muted">Natural: strength 0.6 to 0.8, retune speed 80 to 200 ms. Hard "robot" effect: strength 1 and retune speed 0.</p>
          <label>Original<audio controls src={data.origUrl} /></label>
          <div className="row"><button className="primary" disabled={!!busy} onClick={run}>{result ? '♪ Tune again' : '♪ Tune'}</button></div>
        </section>
      )}

      {result && (
        <section className="card" aria-label="Tuned result">
          <h2>Tuned copy</h2>
          <p className="muted">Average distance from the nearest note: {cents(result.before)} before, {cents(result.after)} after.</p>
          <label>{name}<audio controls src={result.url} /></label>
          <div className="row">
            <button className="ghost" onClick={() => download(result.blob, tunedFileName(name))}>Save as WAV</button>
            {onSendToMix && <button className="primary" onClick={() => onSendToMix([{ name, left: result.samples, right: result.samples }])}>🎚 Send to the Mixing Room</button>}
          </div>
        </section>
      )}
    </div>
  );
}
