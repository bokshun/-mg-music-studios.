# Vocal Room: More effects

A collapsible "🎚 More effects" section in the Vocal Practice Room with seven extra effects, each with a power switch, presets and a Reset button, in the style of a classic effects rack:

Noise gate, Distortion, Chorus, Flanger, Vibrato, Tremolo, Long echo (up to 3 s; the existing Echo stops at 0.8 s).

- **Everything starts OFF.** With all of them off the sound is identical to before (checked: an offline render with the rack off matches the old chain sample for sample).
- **Existing effects, tones, dynamics and pitch code are not changed.** The only edits outside the new files are one component line in `VocalRoom.jsx` and a `setRack` method in `vocalEngine.js`. The rack is wired into the signal path (after the compressor) the first time an effect is switched on, so the existing wiring and its test are untouched.
- Heard live, recorded into the "with effects" take. Settings are remembered on the device (`mg-vocal-rack-v1`).
- Files: `src/lib/vocalRack.js` (ranges, presets, safe settings, audio numbers: pure and tested), `src/lib/vocalRackChain.js` (Web Audio, no libraries), `src/components/VocalRack.jsx`.

Chorus "Strong" preset: gain 80%, delay 40 ms, modulation 0.5 Hz, depth 5%. "Canyon" long echo: 2634 ms.

Not done: a live voice changer (pitch and formant) and a phaser. Not checked: how it sounds on a real voice through real headphones. Needs a human listen.
