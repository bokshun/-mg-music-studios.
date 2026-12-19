import { useEffect, useState } from 'react';
import { RACK_EFFECTS, RACK_ORDER, normalizeRack, applyPreset, resetEffect, presetNameOf, anyOn } from '../lib/vocalRack.js';

const KEY = 'mg-vocal-rack-v1';
const load = () => { try { return normalizeRack(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return normalizeRack(); } };
const save = (rack) => { try { localStorage.setItem(KEY, JSON.stringify(rack)); } catch { /* storage unavailable: settings just are not remembered */ } };

// "More effects": chorus, flanger, vibrato, tremolo, distortion, long echo and a noise gate.
// Each has a power switch, presets and a Reset button. All start OFF, so the room sounds as before until one is switched on.
export default function VocalRack({ getEngine, live }) {
  const [rack, setRack] = useState(load);

  useEffect(() => { if (live) getEngine()?.setRack(rack); }, [live]); // eslint-disable-line react-hooks/exhaustive-deps

  function update(next) {
    const clean = normalizeRack(next);
    setRack(clean); save(clean); getEngine()?.setRack(clean);
  }
  const setParam = (name, k, v) => update({ ...rack, [name]: { ...rack[name], [k]: Number(v) } });
  const toggle = (name) => update({ ...rack, [name]: { ...rack[name], on: !rack[name].on } });

  return (
    <details className="card fx rack" open={anyOn(rack) || undefined}>
      <summary><strong>🎚 More effects</strong> <span className="muted">chorus, flanger, vibrato, tremolo, distortion, long echo, noise gate{anyOn(rack) ? ' (some are on)' : ''}</span></summary>
      <p className="muted">Switch an effect on to hear it. {live ? 'You hear changes right away and they are recorded in the "with effects" take.' : 'Turn the microphone on to hear them.'} Everything above stays exactly as you set it.</p>
      <div className="rack-list">
        {RACK_ORDER.map((name) => {
          const def = RACK_EFFECTS[name]; const e = rack[name]; const current = presetNameOf(e, name);
          return (
            <fieldset key={name} className={e.on ? 'rack-fx on' : 'rack-fx'}>
              <legend>
                <button type="button" className={e.on ? 'power on' : 'power'} role="switch" aria-checked={e.on} aria-label={`${def.label} power`} onClick={() => toggle(name)}>⏻</button> {def.label}
              </legend>
              <p className="muted small">{def.hint}</p>
              {Object.entries(def.params).map(([k, p]) => (
                <label key={k}>
                  <span>{p.label}: <strong>{e[k]}{p.unit && ` ${p.unit}`}</strong></span>
                  <input type="range" min={p.min} max={p.max} step={p.step} value={e[k]} onChange={(ev) => setParam(name, k, ev.target.value)} aria-label={`${def.label} ${p.label}`} />
                </label>
              ))}
              <div className="row">
                <label>Presets
                  <select value={current} onChange={(ev) => ev.target.value && update(applyPreset(rack, name, ev.target.value))} aria-label={`${def.label} presets`}>
                    <option value="">Custom</option>
                    {Object.keys(def.presets).map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
                <button type="button" className="ghost" onClick={() => update(resetEffect(rack, name))}>Reset</button>
              </div>
            </fieldset>
          );
        })}
      </div>
    </details>
  );
}
