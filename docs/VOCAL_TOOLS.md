# Vocal Room tools

A collapsed "Tools" section in the Vocal Practice Room. Everything is off by default.

- **Spectrum analyzer**: bars showing loudness by pitch (50 Hz to 8 kHz) while the mic is on.
- **Oscilloscope**: your sound wave, held steady at a rising zero crossing.
- **Noise generator**: white, pink or brown noise with a volume slider.
- **Background loop**: pick any audio file and play it on repeat under your singing. Use headphones. Up to 10 minutes.

## Safety
The analyzer and scope only read the existing mic analyser. Noise and loop use their own audio context. The effects chain, tone, dynamics and pitch code are not changed. VocalRoom.jsx gets one import and one line.

## Not included
Live Karaoke (vocal removal live) and Audio Masking. Split a song already removes vocals properly.

## Checks
`tests/toolsMath.test.js` (noise colour order, spectrum mapping, scope window). Headless Chrome with a fake mic: see the PR.
