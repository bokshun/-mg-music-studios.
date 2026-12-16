# EQ, compressor and mastering

Built from `src/lib/masterMath.js` (pure rules, tested) and `src/lib/masterChain.js` (the sound chain).

**The chain:** bass shelf, middle band, treble shelf, compressor with make-up gain, a limiter for peaks, and a soft clipper as a last guard so the output never passes 0.98. It is built the same way for live sound and for saving, so what you hear is what you get.

**Presets:** Off, Clean, Warm, Bright, Loud, Radio. Moving any slider makes the preset "Custom".

**Where it is used**
- Create Music loop grid: "Sound shaping" section (EQ, compressor, presets). Heard live and included when the loop is saved as a WAV.
- Lobby "Master a song": pick a finished song (up to 10 minutes), choose a preset or set the sliders, optionally lift the loudest peak to -1 dB, play the result, save as WAV, or send it to the Mixing Room. Runs on the device; nothing is uploaded.

**Checked:** a quiet synthetic song went from an average of -21 dB to about -8 dB with the loudest peak at 0.89 (limit 1.00). A loud loop-grid render with the Loud preset and +6 dB bass did not clip. **Not checked:** how it sounds on real songs; that needs a human listen. This is a simple mastering chain, not a replacement for a human mastering engineer.
