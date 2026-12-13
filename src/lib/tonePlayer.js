// Click and reference-tone playback for the practice tools, using Web Audio only.
// It has its OWN audio context, separate from the microphone chain, so clicks and tones are never mixed into a
// take and none of the effect settings are touched. Use headphones: on speakers they will bleed into the mic.

let ctx = null;

export function audioCtx() {
  const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctor) throw new Error('This browser cannot play sound.');
  if (!ctx || ctx.state === 'closed') ctx = new Ctor();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// A short tick. The first beat of a bar is higher.
export function playClick(when, accent = false, volume = 0.5) {
  const c = audioCtx();
  const o = c.createOscillator(); const g = c.createGain();
  o.type = 'sine'; o.frequency.value = accent ? 1500 : 1000;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), when + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  o.connect(g); g.connect(c.destination);
  o.start(when); o.stop(when + 0.06);
}

// A finite run of clicks, scheduled at once (used for the count-in). Returns the time the beat AFTER the last click falls.
export function scheduleCountIn(bpm, beats, startAt, volume) {
  const per = 60 / Math.min(240, Math.max(30, bpm));
  for (let i = 0; i < beats; i++) playClick(startAt + i * per, i === 0, volume);
  return startAt + beats * per;
}

// A steady click that keeps going until stopped (used while recording). Schedules a little ahead of time.
export function startMetronome(bpm, startAt, volume, beatsPerBar = 4) {
  const per = 60 / Math.min(240, Math.max(30, bpm));
  let next = startAt; let n = 0;
  const c = audioCtx();
  const timer = setInterval(() => {
    while (next < c.currentTime + 0.15) { playClick(Math.max(next, c.currentTime), n % beatsPerBar === 0, volume); next += per; n += 1; }
  }, 25);
  return () => clearInterval(timer);
}

// A soft sung-style reference note with a gentle attack and release so it never clicks.
export function playTone(freq, when, duration, volume = 0.25) {
  const c = audioCtx();
  const o = c.createOscillator(); const g = c.createGain(); const lp = c.createBiquadFilter();
  o.type = 'triangle'; o.frequency.value = freq;
  lp.type = 'lowpass'; lp.frequency.value = 2200;
  const a = Math.min(0.04, duration / 4); const r = Math.min(0.12, duration / 3);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(volume, when + a);
  g.gain.setValueAtTime(volume, Math.max(when + a, when + duration - r));
  g.gain.linearRampToValueAtTime(0.0001, when + duration);
  o.connect(lp); lp.connect(g); g.connect(c.destination);
  o.start(when); o.stop(when + duration + 0.02);
  return () => { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0.0001, c.currentTime, 0.02); o.stop(c.currentTime + 0.1); } catch { /* already stopped */ } };
}
