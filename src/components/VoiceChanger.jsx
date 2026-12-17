import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BLOCK_TYPES, VOICE_CATEGORIES, VOICES, MAX_BLOCKS, CUSTOM_LIMIT, addBlock, removeBlock, resetBlock, setBlockParam, applyBlockPreset, presetNameOf,
  chainSummary, voicesIn, findVoice, makeCustomVoice, addCustomVoice, parseCustomVoices, normalizeBlocks,
} from '../lib/voiceMath.js';
import { VoiceEngine, decodeToBuffer, applyVoice, bufferToWav, SAMPLE_MAX_SECONDS, TAKE_MAX_SECONDS } from '../lib/voiceEngine.js';

const CUSTOM_KEY = 'mg-voices-custom-v1';
const readCustom = () => { try { return parseCustomVoices(localStorage.getItem(CUSTOM_KEY)); } catch { return []; } };
const safe = (s) => String(s).replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'voice';

// Voice Changer: pick a voice, say something, hear it. Each voice is a chain of effects you can open and change.
// It works inside the studio (a website cannot change your voice in other apps).
export default function VoiceChanger({ onBack, onSendToMix }) {
  const engineRef = useRef(null);
  const audioRef = useRef(null);
  const meterRef = useRef(null);
  const [custom, setCustom] = useState(readCustom);
  const [category, setCategory] = useState('Locations');
  const [voiceId, setVoiceId] = useState('concert-hall');
  const [blocks, setBlocks] = useState(() => findVoice('concert-hall').blocks);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState(0);
  const [micOn, setMicOn] = useState(false);
  const [preview, setPreview] = useState(false);
  const [capturing, setCapturing] = useState(''); // '', 'sample' or 'take'
  const [sample, setSample] = useState(null); // AudioBuffer
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [takes, setTakes] = useState([]);
  const [saveName, setSaveName] = useState('');
  const [listenUrl, setListenUrl] = useState('');
  const supported = useMemo(() => VoiceEngine.isSupported(), []);
  const voice = findVoice(voiceId, custom);

  useEffect(() => () => { engineRef.current?.stop(); }, []);
  useEffect(() => () => { if (listenUrl) URL.revokeObjectURL(listenUrl); }, [listenUrl]);
  useEffect(() => { engineRef.current?.setVoice(normalizeBlocks(blocks)); }, [blocks]);
  useEffect(() => {
    if (!micOn) return undefined;
    let raf; const tick = () => { const l = engineRef.current?.level() ?? 0; if (meterRef.current) meterRef.current.style.width = `${Math.round(l * 100)}%`; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [micOn]);

  const engine = () => (engineRef.current ??= new VoiceEngine());

  function pickVoice(v) { setVoiceId(v.id); setBlocks(v.blocks.map((b) => ({ ...b }))); setSel(0); setSaveName(v.category === 'Custom' ? v.name : ''); }
  function pickCategory(c) { setCategory(c); const first = voicesIn(c, custom)[0]; if (first) pickVoice(first); }

  async function turnOnMic() {
    setError('');
    try { await engine().start(); engine().setVoice(normalizeBlocks(blocks)); setMicOn(true); }
    catch (err) { setError(err?.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in your browser settings, then try again.' : err?.message || 'Could not open the microphone.'); }
  }
  async function turnOffMic() { await engine().stop(); setMicOn(false); setPreview(false); setCapturing(''); }
  function togglePreview() { const next = !preview; engine().setPreview(next); setPreview(next); }

  async function finishCapture(kind) {
    const blob = await engine().stopCapture(); setCapturing('');
    if (!blob || !blob.size) { setError('Nothing was recorded. Check the microphone and try again.'); return; }
    setBusy('Working on it…');
    try {
      const raw = await decodeToBuffer(blob);
      if (kind === 'sample') { setSample(raw); }
      else {
        const out = bufferToWav(await applyVoice(raw, normalizeBlocks(blocks)));
        const url = URL.createObjectURL(out.blob);
        setTakes((t) => [{ id: Date.now(), name: `${voice?.name || 'Voice'} take ${t.length + 1}`, url, ...out }, ...t].slice(0, 8));
      }
    } catch (err) { setError(err?.message || 'Could not process that recording.'); }
    setBusy('');
  }
  async function toggleCapture(kind) {
    setError('');
    if (capturing === kind) { await finishCapture(kind); return; }
    if (capturing) return;
    engine().startCapture(); setCapturing(kind);
    const limit = kind === 'sample' ? SAMPLE_MAX_SECONDS : TAKE_MAX_SECONDS;
    const started = engine().rec;
    setTimeout(() => { if (engine().rec && engine().rec === started) finishCapture(kind); }, limit * 1000);
  }

  async function pickFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setError(''); setBusy('Reading the file…');
    try {
      const buf = await decodeToBuffer(f);
      if (buf.duration > 60) throw new Error('Please use a clip under a minute for a sample.');
      setSample(buf);
    } catch (err) { setError(err?.message || 'Could not read that file.'); }
    setBusy('');
  }

  async function listen() {
    if (!sample) { setError('Record a sample first (or choose a file), then press Listen.'); return; }
    setError(''); setBusy('Making your voice…');
    try {
      const out = bufferToWav(await applyVoice(sample, normalizeBlocks(blocks)));
      const url = URL.createObjectURL(out.blob); setListenUrl(url);
      requestAnimationFrame(() => { audioRef.current?.play().catch(() => {}); });
    } catch (err) { setError(err?.message || 'Could not make that voice.'); }
    setBusy('');
  }
  function stopListen() { const a = audioRef.current; if (a) { a.pause(); a.currentTime = 0; } }

  function saveVoice() {
    const v = makeCustomVoice(saveName, blocks, custom);
    if (!v) { setError('Type a name for your voice first.'); return; }
    const next = addCustomVoice(custom, v); setCustom(next); setCategory('Custom'); setVoiceId(next.find((x) => x.name === v.name)?.id || v.id);
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(next.map(({ name, blocks: b }) => ({ name, blocks: b })))); } catch { /* storage full or blocked */ }
    setError('');
  }
  function deleteCustom() {
    if (voice?.category !== 'Custom') return;
    const next = custom.filter((v) => v.id !== voice.id); setCustom(next);
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(next.map(({ name, blocks: b }) => ({ name, blocks: b })))); } catch { /* ignore */ }
    pickVoice(VOICES[0]); setCategory(VOICES[0].category);
  }

  const block = blocks[sel];
  const def = block && BLOCK_TYPES[block.type];
  const list = voicesIn(category, custom);

  if (!supported) return (<div className="center"><div className="card"><h1>Voice Changer</h1><p className="error" role="alert">This browser cannot use the microphone here. Try a current Safari, Chrome, Edge or Firefox.</p><button onClick={onBack}>← Back</button></div></div>);

  return (
    <div className="voicechanger">
      <header className="vc-top"><button onClick={onBack}>← Back</button><h1>🎙 Voice Changer</h1></header>
      <p className="muted vc-note">Pick a voice, record a short sample, press Listen. It works inside the studio; a website cannot change your voice in other apps.</p>

      <section className="card vc-mic">
        {!micOn ? <button className="primary" onClick={turnOnMic}>🎤 Turn on microphone</button> : <button onClick={turnOffMic}>Turn off microphone</button>}
        <div className="vc-meter" aria-hidden="true"><div ref={meterRef} /></div>
        <label className="vc-file">or use a clip <input type="file" accept="audio/*" onChange={pickFile} aria-label="Choose an audio clip" /></label>
      </section>

      <div className="vc-chips" role="tablist" aria-label="Voice groups">
        {VOICE_CATEGORIES.filter((c) => c !== 'Custom' || custom.length).map((c) => (
          <button key={c} role="tab" aria-selected={category === c} className={category === c ? 'chip on' : 'chip'} onClick={() => pickCategory(c)}>{c}</button>
        ))}
      </div>
      <div className="vc-voices">
        {list.map((v) => <button key={v.id} className={v.id === voiceId ? 'voice on' : 'voice'} onClick={() => pickVoice(v)}>🔊 {v.name}</button>)}
      </div>
      <p className="vc-chain" aria-live="polite"><strong>{voice?.name}</strong>: {chainSummary(blocks)}</p>

      <div className="vc-actions">
        <button className={capturing === 'sample' ? 'primary rec' : 'primary'} disabled={!micOn || capturing === 'take'} onClick={() => toggleCapture('sample')}>{capturing === 'sample' ? '■ Stop sample' : '● Sample'}</button>
        <button className="primary" disabled={!sample || !!busy} onClick={listen}>▶ Listen</button>
        <button disabled={!listenUrl} onClick={stopListen}>■ Stop</button>
        <button disabled={!micOn} aria-pressed={preview} className={preview ? 'on' : ''} onClick={togglePreview}>🎧 Preview{preview ? ' on' : ''}</button>
        <button onClick={() => setEditing((e) => !e)} aria-expanded={editing}>✎ Edit</button>
      </div>
      {preview && <p className="muted">Preview plays your voice live. Use headphones, or it will squeal.</p>}
      {sample && <p className="muted">Sample ready ({sample.duration.toFixed(1)} s). Pick another voice and press Listen to compare.</p>}
      {busy && <p className="muted" role="status">{busy}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {listenUrl && <audio ref={audioRef} src={listenUrl} controls className="vc-audio" aria-label="Your sample in this voice" />}

      {editing && (
        <section className="card vc-edit" aria-label={`Edit ${voice?.name}`}>
          <h2>Edit {voice?.name}</h2>
          <ol className="vc-blocks">
            {blocks.length === 0 && <li className="muted">No effects. This is your own voice.</li>}
            {blocks.map((b, i) => <li key={i}><button className={i === sel ? 'blk on' : 'blk'} onClick={() => setSel(i)}>{i + 1}. {BLOCK_TYPES[b.type].label}</button></li>)}
          </ol>
          <div className="vc-edit-bar">
            <select aria-label="Add effect" value="" onChange={(e) => { if (e.target.value) { setBlocks((bl) => addBlock(bl, e.target.value)); setSel(blocks.length); } }} disabled={blocks.length >= MAX_BLOCKS}>
              <option value="">＋ Add effect…</option>
              {Object.entries(BLOCK_TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </select>
            <button disabled={!block} onClick={() => { setBlocks((bl) => removeBlock(bl, sel)); setSel(Math.max(0, sel - 1)); }}>Remove effect</button>
          </div>
          {block && def && (
            <div className="vc-params">
              <h3>{def.label}</h3>
              {Object.entries(def.params).map(([k, p]) => (
                <label key={k} className="vc-slider"><span>{p.label}: <strong>{block[k]}{p.unit ? ` ${p.unit}` : ''}</strong></span>
                  <input type="range" min={p.min} max={p.max} step={p.step} value={block[k]} aria-label={p.label} onChange={(e) => setBlocks((bl) => setBlockParam(bl, sel, k, e.target.value))} />
                </label>
              ))}
              <div className="vc-edit-bar">
                <select aria-label="Presets" value={presetNameOf(block)} onChange={(e) => e.target.value && setBlocks((bl) => applyBlockPreset(bl, sel, e.target.value))}>
                  <option value="">--- Select preset ---</option>
                  {Object.keys(def.presets).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <button onClick={() => setBlocks((bl) => resetBlock(bl, sel))}>Reset</button>
              </div>
            </div>
          )}
          <div className="vc-save">
            <input value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={30} placeholder="Name your voice" aria-label="Voice name" />
            <button className="primary" onClick={saveVoice} disabled={custom.length >= CUSTOM_LIMIT && !custom.some((v) => v.name.toLowerCase() === saveName.trim().toLowerCase())}>Save as my voice</button>
            {voice?.category === 'Custom' && <button onClick={deleteCustom}>Delete this voice</button>}
          </div>
          <p className="muted">My voices are saved on this device for now.</p>
        </section>
      )}

      <section className="card vc-rec">
        <h2>Record with this voice</h2>
        <button className={capturing === 'take' ? 'primary rec' : 'primary'} disabled={!micOn || capturing === 'sample'} onClick={() => toggleCapture('take')}>{capturing === 'take' ? '■ Stop recording' : '● Record'}</button>
        <h3>Recordings</h3>
        {takes.length === 0 && <p className="muted">Nothing yet. Takes stay in this window until you leave the room, so save the ones you like.</p>}
        <ul className="vc-takes">
          {takes.map((t) => (
            <li key={t.id}>
              <strong>{t.name}</strong>
              <audio src={t.url} controls aria-label={t.name} />
              <div className="vc-edit-bar">
                <a className="btnlink" href={t.url} download={`${safe(t.name)}.wav`}>Save WAV</a>
                {onSendToMix && <button onClick={() => onSendToMix([{ name: t.name, left: t.left, right: t.right }])}>Send to Mixing Room</button>}
                <button onClick={() => { URL.revokeObjectURL(t.url); setTakes((all) => all.filter((x) => x.id !== t.id)); }}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
