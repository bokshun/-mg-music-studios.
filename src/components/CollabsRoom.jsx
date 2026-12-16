import { useEffect, useState } from 'react';
import { renderLoop } from '../lib/beatEngine.js';
import { STARTERS, countNotes } from '../lib/beatMath.js';
import ReadWords from './ReadWords.jsx';

const DRAFT_KEY = 'mg-collabs-draft-v1';
const BEAT_BARS = 16;

function readDraft() {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || {}; } catch { return {}; }
}

// The Collabs Room: one guided path for a song. Pick a style, add lyrics, make the beat,
// record a vocal, then mix. Words stay on this device for now (a private library save comes later).
export default function CollabsRoom({ onBack, beat, onPickStyle, onMakeBeat, onSendToMix, onOpenVocal }) {
  const [title, setTitle] = useState(() => readDraft().title ?? '');
  const [lyrics, setLyrics] = useState(() => readDraft().lyrics ?? '');
  const [styleId, setStyleId] = useState(() => readDraft().styleId ?? '');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, lyrics, styleId })); } catch { /* storage may be off */ }
  }, [title, lyrics, styleId]);

  function pickStyle(s) {
    setStyleId(s.id);
    onPickStyle({ beat: s.make(), bpm: s.bpm, keyIndex: 0 });
  }

  async function loadLyricsFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setLyrics(await f.text()); setError(''); } catch { setError('Could not read that file. Try a plain .txt file, or paste the words.'); }
  }

  async function sendToMix() {
    setError(''); setBusy('Getting your beat ready…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const out = await renderLoop({ beat: beat.beat, bpm: beat.bpm, keyIndex: beat.keyIndex, mutes: {}, volumes: {}, bars: BEAT_BARS });
      const name = `${title.trim() || 'My song'} - Beat`;
      onSendToMix([{ name, left: out.channels[0], right: out.channels[1] }]);
    } catch (err) { setError(err?.message || 'Could not get the beat ready.'); }
    setBusy('');
  }

  const hasBeat = !!beat && countNotes(beat.beat) + beat.beat.drums.kick.filter(Boolean).length > 0;
  const style = STARTERS.find((s) => s.id === styleId);

  return (
    <div className="lobby create collabs">
      <header className="bar">
        <div><p className="eyebrow">Marianas Grown Productions</p><h1>Collabs Room</h1></div>
        <button className="ghost" onClick={onBack}>← Back to the lobby</button>
      </header>
      <p className="muted">One path for a song: pick a style, add the words, make the beat, record your voice, then mix. Your words stay on this device for now.</p>

      <section className="card">
        <h2>1. Name and style</h2>
        <label className="bpm">Song name
          <input type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="My new song" />
        </label>
        <p className="muted">Style gives you a starter beat and tempo. You can change everything after.</p>
        <div className="row">
          {STARTERS.map((s) => (
            <button key={s.id} className={`ghost ${styleId === s.id ? 'on' : ''}`} aria-pressed={styleId === s.id} onClick={() => pickStyle(s)}>{s.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>2. The words</h2>
        <p className="muted">Type or paste them, or load a .txt file. Words from another site, such as a song you made somewhere else, go here too.</p>
        <textarea className="lyrics" rows={10} value={lyrics} onChange={(e) => setLyrics(e.target.value)} placeholder={'[Verse]\n…\n\n[Chorus]\n…'} aria-label="Lyrics" />
        <div className="row">
          <label className="ghost filebtn">Load words from a file
            <input type="file" accept=".txt,text/plain" onChange={loadLyricsFile} hidden />
          </label>
          <span className="muted">{lyrics.trim() ? `${lyrics.trim().split(/\s+/).length} words` : 'No words yet'}</span>
        </div>
        <ReadWords words={lyrics} onUse={setLyrics} />
      </section>

      <section className="card">
        <h2>3. The beat</h2>
        <p className="muted">{hasBeat ? `${style ? style.label + ' beat' : 'Your beat'} at ${beat.bpm} BPM is ready.` : 'Pick a style above, or open the beat maker and start from empty.'}</p>
        <div className="row">
          <button className="primary" onClick={onMakeBeat}>{hasBeat ? 'Change the beat' : 'Open the beat maker'}</button>
        </div>
      </section>

      <section className="card">
        <h2>4. Record and mix</h2>
        <p className="muted">Record your vocal in the Vocal Practice Room (your words are saved here). Then send the beat to the Mixing Room and add your recording as a track.</p>
        <div className="row">
          <button className="ghost" onClick={onOpenVocal}>🎤 Record in the Vocal Practice Room</button>
          <button className="primary" disabled={!hasBeat || !!busy} onClick={sendToMix}>🎚 Send the beat to the Mixing Room</button>
        </div>
        {busy && <p className="muted" role="status">{busy}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
