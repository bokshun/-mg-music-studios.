import { useEffect, useState } from 'react';
import { detectFrameHz, makeSmoother } from '../lib/livePitch.js';
import { liveNote, tuneStatus } from '../lib/practiceMath.js';

// Shows the note you are singing right now and how far it is from the target: the note the warm-up is playing, or
// otherwise the nearest note of the key chosen under Pitch correction. Reads the mic analyser only; changes nothing.
export default function LivePitch({ getEngine, tune, targetMidi }) {
  const [reading, setReading] = useState(null);

  useEffect(() => {
    const smooth = makeSmoother(5);
    let raf; let last = 0; const buf = { data: null };
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 50) return; // about 20 readings a second
      last = t;
      const e = getEngine();
      const an = e?.nodes?.analyser; const sr = e?.ctx?.sampleRate;
      if (!an || !sr) return;
      if (!buf.data || buf.data.length !== an.fftSize) buf.data = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(buf.data);
      const hz = smooth(detectFrameHz(buf.data, sr));
      setReading(hz > 0 ? liveNote(hz, { key: tune.key, scale: tune.scale, targetMidi }) : null);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getEngine, tune.key, tune.scale, targetMidi]);

  const status = reading ? tuneStatus(reading.cents) : 'none';
  const pos = reading ? Math.max(-50, Math.min(50, reading.cents)) : 0;
  return (
    <section className="card livepitch" aria-label="Live note">
      <div className="row">
        <h2>Live note</h2>
        <span className="muted">{targetMidi !== null && targetMidi !== undefined ? 'Target: the warm-up note' : `Target: nearest note in ${tune.key} ${tune.scale}`}</span>
      </div>
      <div className={`lp-note ${status}`}>
        <strong className="lp-name">{reading ? reading.name : '–'}</strong>
        <span className="lp-detail">{reading ? `${reading.cents > 0 ? '+' : ''}${reading.cents} cents ${reading.cents > 0 ? 'sharp' : reading.cents < 0 ? 'flat' : ''} of ${reading.targetName}` : 'Sing a note…'}</span>
      </div>
      <div className="lp-bar" role="img" aria-label={reading ? `${reading.cents} cents from ${reading.targetName}` : 'No note'}>
        <span className="lp-zone" />
        <span className="lp-mid" />
        <span className={`lp-dot ${status}`} style={{ left: `${50 + pos}%`, opacity: reading ? 1 : 0.2 }} />
      </div>
      <div className="row lp-scale"><span className="muted">flat</span><span className="muted">in tune</span><span className="muted">sharp</span></div>
    </section>
  );
}
