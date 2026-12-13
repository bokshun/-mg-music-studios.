import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { formatTime } from '../lib/fxMath.js';
import { activeLine, clearTimes, lineFill, linesToLrc, parseLyrics, spreadEvenly, stampLine } from '../lib/singAlong.js';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Sing-along: drop in any song to practise with, and read the words as they come up, filling in gold as you sing.
// The song plays through the page's own audio element, NOT through the microphone chain, so it never goes into a
// recorded take and none of the effects, tone or dynamics settings are touched. Files stay on this device.
const SingAlong = forwardRef(function SingAlong({ recording }, ref) {
  const audio = useRef(null);
  const startedByRecord = useRef(false);
  const [song, setSong] = useState(null); // { name, url }
  const [duration, setDuration] = useState(0);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [withRecord, setWithRecord] = useState(true);
  const [raw, setRaw] = useState('');
  const [lines, setLines] = useState([]);
  const [format, setFormat] = useState('empty');
  const [tapAt, setTapAt] = useState(-1); // index of the line waiting to be tapped, -1 = not tapping
  const [drag, setDrag] = useState(false);
  const [note, setNote] = useState('');

  const timed = lines.length > 0 && lines.every((l) => l.start !== undefined);
  const parsed = useMemo(() => parseLyrics(raw), [raw]);
  useEffect(() => { setLines(parsed.lines); setFormat(parsed.format); setTapAt(-1); }, [parsed]);

  // Follow the song's clock while it plays.
  useEffect(() => {
    let raf;
    const tick = () => { if (audio.current) setNow(audio.current.currentTime); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume, song]);
  useEffect(() => () => { if (song?.url) URL.revokeObjectURL(song.url); }, [song]);

  const loadSong = useCallback((file) => {
    if (!file) return;
    if (!/^audio\//.test(file.type) && !/\.(mp3|wav|m4a|aac|ogg|oga|flac|webm)$/i.test(file.name)) {
      setNote('That does not look like an audio file. Try an MP3, WAV, M4A or OGG.'); return;
    }
    setNote(''); setDuration(0); setNow(0); setPlaying(false);
    setSong({ name: file.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(file) });
  }, []);

  const loadLyricsFile = async (file) => {
    if (!file) return;
    try { setRaw(await file.text()); setNote(''); } catch { setNote('Could not read that lyrics file.'); }
  };

  useImperativeHandle(ref, () => ({
    // Called by the room when Record is pressed: start the song with it, so you sing along from the first note.
    beforeRecord() {
      const a = audio.current; startedByRecord.current = false;
      if (!song || !a || !withRecord) return null;
      if (a.ended || (duration && a.currentTime >= duration - 0.2)) a.currentTime = 0;
      const info = { name: song.name, offset: a.currentTime };
      a.play().then(() => { startedByRecord.current = true; }).catch(() => setNote('Press play on the song to start it (the browser blocked auto-start).'));
      return info;
    },
    afterRecord() {
      const a = audio.current;
      if (a && withRecord && song) a.pause();
      startedByRecord.current = false;
    },
  }), [song, withRecord, duration]);

  const idx = activeLine(lines, now);
  const lineWindow = timed ? [idx - 1, idx, idx + 1, idx + 2] : [];

  // Tap to time: play the song and press the button as each line begins. Saves as .lrc to reuse next time.
  const startTap = () => {
    if (!song || !lines.length) return;
    setLines((l) => clearTimes(l)); setTapAt(0);
    audio.current.currentTime = 0; audio.current.play().catch(() => {});
  };
  const tap = () => {
    if (tapAt < 0) return;
    const next = stampLine(lines, tapAt, audio.current.currentTime);
    setLines(next);
    if (tapAt + 1 >= lines.length) setTapAt(-1); else setTapAt(tapAt + 1);
  };
  const undoTap = () => {
    if (tapAt <= 0) return;
    setLines((l) => stampLine(l, tapAt - 1, 0).map((x, i) => (i >= tapAt - 1 ? { text: x.text } : x)));
    setTapAt(tapAt - 1);
  };
  const spread = () => { if (duration) setLines((l) => spreadEvenly(l, duration)); };

  return (
    <section className="card sing" aria-label="Sing along">
      <h2>Sing along</h2>
      <p className="muted">Choose any song you want to practise on. It plays in your headphones and is <strong>not</strong> mixed into your recording, so your voice stays clean. Press <strong>Record</strong> and the song starts with you. Your files stay on this device.</p>

      <div
        className={`drop${drag ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); loadSong(e.dataTransfer.files?.[0]); }}
      >
        <strong>{song ? song.name : 'Drop your song here'}</strong>
        <label className="ghost filebtn">
          {song ? 'Choose a different song' : 'Choose a song'}
          <input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac" hidden disabled={recording} onChange={(e) => loadSong(e.target.files?.[0])} />
        </label>
      </div>
      {note && <p className="error" role="alert">{note}</p>}

      {song && (
        <div className="sing-player">
          <audio
            ref={audio} src={song.url} controls preload="metadata"
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
          />
          <div className="row">
            <label className="sing-vol"><span>Song volume: <strong>{Math.round(volume * 100)}%</strong></span>
              <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
            </label>
            <label className="toggle">
              <input type="checkbox" checked={withRecord} onChange={(e) => setWithRecord(e.target.checked)} />
              Start the song when I press Record
            </label>
          </div>
        </div>
      )}

      <details className="sing-lyrics" open={!lines.length}>
        <summary>Lyrics {lines.length ? `(${lines.length} lines${timed ? ', timed' : ''})` : ''}</summary>
        <p className="muted">Paste the words, or load a lyrics file. Timed lyrics (<code>.lrc</code> or a lyrics <code>.json</code> from the video generator) fill in gold as the song plays. Plain words can be timed by tapping along, below.</p>
        <textarea rows={6} placeholder="Paste lyrics here, one line per row. Timed lines look like [00:12.50] words" value={raw} onChange={(e) => setRaw(e.target.value)} />
        <div className="row">
          <label className="ghost filebtn">Load lyrics file
            <input type="file" accept=".lrc,.json,.txt,text/plain,application/json" hidden onChange={(e) => { loadLyricsFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {lines.length > 0 && !timed && song && tapAt < 0 && <button className="primary" onClick={startTap}>Tap to time the lyrics</button>}
          {lines.length > 0 && !timed && duration > 0 && tapAt < 0 && <button className="ghost" onClick={spread}>Spread evenly (rough)</button>}
          {timed && <button className="ghost" onClick={() => download(new Blob([linesToLrc(lines)], { type: 'text/plain' }), `${song?.name || 'lyrics'}.lrc`)}>Save timings (.lrc)</button>}
          {raw && tapAt < 0 && <button className="ghost" onClick={() => setRaw('')}>Clear lyrics</button>}
        </div>
      </details>

      {tapAt >= 0 && (
        <div className="tap">
          <p>Next line: <strong>{lines[tapAt]?.text}</strong></p>
          <div className="row">
            <button className="primary tapbtn" onClick={tap}>Tap when this line starts</button>
            <button className="ghost" disabled={tapAt === 0} onClick={undoTap}>Back one line</button>
            <button className="ghost" onClick={() => setTapAt(-1)}>Stop</button>
          </div>
        </div>
      )}

      {lines.length > 0 && (
        <div className={`guide${recording ? ' rec' : ''}`} aria-live="off" aria-label="Lyrics guide">
          {timed ? (
            idx < 0 && now < (lines[0].start ?? 0) ? (
              <p className="guide-wait">Starts in {Math.max(0, Math.ceil((lines[0].start ?? 0) - now))}s · {lines[0].text}</p>
            ) : lineWindow.map((i) => {
              const l = lines[i];
              if (!l) return <p key={`gap${i}`} className="guide-line gap">&nbsp;</p>;
              if (i === idx) {
                const fill = Math.round(lineFill(l, now) * 100);
                return <p key={i} className="guide-line now" style={{ backgroundImage: `linear-gradient(90deg, var(--gold) ${fill}%, #fff ${fill}%)` }}>{l.text}</p>;
              }
              return <p key={i} className={`guide-line ${i < idx ? 'past' : 'next'}`}>{l.text}</p>;
            })
          ) : (
            lines.map((l, i) => <p key={i} className="guide-line next plain">{l.text}</p>)
          )}
          {timed && playing && <p className="muted guide-time">{formatTime(now)}{duration ? ` / ${formatTime(duration)}` : ''}</p>}
        </div>
      )}
    </section>
  );
});

export default SingAlong;
