# Mixing Room (milestone 1)

Open it from the Lobby with the **Mixing Room** button (works in `?mock=1` too, because it only uses files you pick on your own device).

## What it does
- Load any number of WAV or MP3 files. Nothing is uploaded; it all stays in the browser.
- Play them together in sync, with **volume, pan, mute, solo** for each track and a **nudge** (±5 s, in 10 ms steps) to line a track up.
- **Voice by section.** Set two or more tracks to "Voice option" (for example one file with Bokshun 1 singing and one with Flomar singing, both made from the same song). Everything set to "Plays the whole song" (band, backing singers, the girl) keeps playing. Then list who sings where, one line per section:

```
# start-end  voice name
0:11-0:25 Flomar
0:53-1:14 Flomar
```
  Anything not listed uses the default voice. Each change crossfades over 30 ms, so there are no clicks. Later lines win where two overlap. Problems (unknown name, end before start, two tracks with the same name) are shown next to the box.
- **Save mix as WAV** renders the same mix to a 16-bit stereo WAV. If the mix would clip, its level is lowered to a -1 dB ceiling and the person is told.

## How it is built
- `src/lib/mixMath.js`: all the mixing decisions as plain functions (pan law, solo/mute, cut-list parsing and tidying, voice crossfade envelopes, and the offline mixdown). Unit tested.
- `src/lib/mixEngine.js`: Web Audio playback only (decode, play, pause, seek, live volume/pan).
- `src/components/MixingRoom.jsx`: the screen.
- Export uses `encodeWav` from `fxMath.js`.

## Tested
- `npm test`: 14 new unit tests for the mixing maths (all pass).
- Real files: mixing two 3-minute stereo songs with two swap sections took about half a second. Inside each swap section the output matched the second voice file exactly (correlation 1.000); everywhere else it matched the first (1.000).
- `npm run build` succeeds.

## Not tested yet / limits
- The screen and Web Audio playback were **not** run in a real browser in this build environment. Please try it in Chrome or Edge with two or three files.
- Mute, solo and role changes while playing restart playback from the current spot (a tiny gap). Volume and pan on "Plays the whole song" tracks change live.
- It does not line up files by itself. Versions of a song made separately by Suno can differ in length by a few seconds, so use Nudge or pick versions of similar length.
- Saving and reloading a mix, waveform display and effects are not part of this milestone.
- No Supabase reads or writes, no storage access, no database changes.

## Split a song (voice and music)
A card at the top of the Mixing Room separates a song into its **voice** and its **music** (drums + bass + other), using Meta's Demucs model (MIT licence) through `demucs-web` and `onnxruntime-web` (both MIT, free).

- Runs in the visitor's own browser. Nothing is uploaded, no server, no per-song cost. It works on any device the person is logged in on.
- The heavy code and the model load only when Split is pressed, so the rest of the studio loads as before.
- The model (about 170 MB) downloads from Hugging Face the first time and is kept by the browser (Cache Storage). To remove that outside dependency later, copy `htdemucs_embedded.onnx` into the studio's own storage and change `MODEL_URL` in `src/lib/stemRunner.js`. That is a production storage change and needs review first.
- Speed depends on the device. With WebGPU it is roughly 3x realtime on a good chip; without it, the slower WebAssembly route is used and a 3-minute song can take 10 minutes or more.
- Songs up to 6 minutes (memory limit). Cancel is available at any time.
- Results can be added to the mix as two ordinary tracks ("... - Instrumental", "... - Vocals") or saved as WAV.
- The Mixing Room's existing tracks, cut list and export are unchanged. The Vocal Room is untouched.

Not built yet: saving the split files to the Supabase library, and a one-click "send a Vocal Room take to the Mixing Room".

Files: `src/lib/stemSplit.js` (pure helpers, tested), `src/lib/stemRunner.js` (loads the AI), `src/components/SplitSong.jsx`, `tests/stemSplit.test.js`.
