# Voice Changer

A Voxal-style voice changer inside the studio. Pick a voice, record a short sample, press Listen.

## What it does
- 24 built-in voices in groups: Locations, Sci-Fi, Strange & Silly, Radio & phone, Singing, plus My voices.
- Every voice is a chain of effects you can open with **Edit**: Amplify, 3 Band Equalizer, Reverb, Echo, Pitch, Robot, Distortion, Radio / phone, Tremolo, Chorus. Add, remove, presets, Reset, sliders.
- **Save as my voice** keeps your own chain on this device (`mg-voices-custom-v1`, up to 30).
- **Sample / Listen**: record up to 20 seconds (or choose a clip under a minute), hear it in the chosen voice.
- **Preview**: your live voice through the chain. Use headphones.
- **Record**: a take with the voice, up to 3 minutes. **Save WAV** or **Send to Mixing Room**.

## What it cannot do
A website cannot change your voice inside Skype, Discord or other apps. It works inside the studio only.

## How it is built
- `src/lib/voiceMath.js`: pure rules (effects, ranges, presets, voices, custom voices). Tested in Node.
- `src/lib/voiceChain.js`: effects as Web Audio nodes. The same code runs live and offline, so a saved take sounds like Listen. Pitch uses two delay taps that slide along a ramp and cross-fade (works with plain Web Audio nodes). A limiter at the end stops clipping.
- `src/lib/voiceEngine.js`: microphone, live preview, raw capture. Takes are processed afterwards, so reverb and echo tails are never cut off.
- `src/components/VoiceChanger.jsx`: the screen.
- The Vocal Practice Room is not changed.

## Checks run
- Unit tests for the rules (`tests/voiceMath.test.js`).
- Every voice rendered offline with a test tone in headless Chrome: no NaN, peaks under 1.0.
- Pitch accuracy (energy centre of the spectrum) within 2.5% for the shifts tested (-12 to +12 semitones).
- Headless Chrome with a fake microphone: sample, listen, preview, edit, save my voice, reload, record, send to the Mixing Room. No console errors.

## Not checked
- Real voices on real headphones. Pitch shifting by a delay line can sound slightly grainy on large shifts.
- iPhone Safari (MediaRecorder format and the live preview).

## Later
- Save My voices to the private library so they follow the person to any device.
- A hotkey and a "use in another app" helper are out of scope for a website.
