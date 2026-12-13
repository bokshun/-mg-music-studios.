# MG Vocal Practice Room

Status: **milestone 2 of 3**. Recording, live effects and adjustable pitch correction. Coaching is not built yet.

## What it does
- Opens the microphone with the browser's voice-call processing turned off (no echo cancellation, noise suppression or auto-gain), so singing is captured raw.
- Live effect chain: mic level, low cut, warmth / presence / air EQ, compressor, echo (time, repeats, mix), reverb (size, mix), output level. Five presets: Clean, Warm room, Bright pop, Big hall, Slapback echo.
- "Hear myself" monitoring, **off by default** (use headphones, or the speakers will feed back).
- Input level meter with a clipping warning.
- Records two takes at once: **with effects** and the **original, unprocessed** mic signal. The original is what later coaching will measure.
- Playback of both takes in the page, and download of either as a 16-bit WAV.

## Pitch correction (milestone 2)
- Pick a **key and scale** (Major, Natural minor, Major or Minor pentatonic, Blues, Chromatic), then press **Tune** on any take. **Suggest key** listens to the take and guesses the key (Major or Natural minor only); it is a guess, so check it.
- **Strength** (0 to 1): how much of the error is corrected. **Retune speed** (0 to 400 ms): 0 jumps to the note instantly (the hard "robot" sound); higher values glide in and keep more natural movement.
- Tuning works on the **original (no effects)** take and produces a **new corrected copy**; the original is never changed. The corrected copy plays in the page and downloads as a 16-bit mono WAV.
- After tuning, the room re-measures the result and shows the average distance from the nearest note before and after, plus a pitch graph (grey = sung, green = corrected).
- How it works: pitch is detected with the YIN method, snapped to the nearest note of the key (with a small hysteresis so notes between two scale notes do not flicker), smoothed by Strength and Retune speed, then applied with time-domain PSOLA. Everything is written for this repo in plain JavaScript (`src/lib/pitchMath.js`, `pitchShift.js`, `tuneTake.js`): **no new dependencies, no paid services, no samples**.

## Sing along (milestone 2b)
- A **Sing along** card sits between the microphone and the effects. **Drop your song here** (or Choose a song): any MP3, WAV, M4A, OGG or FLAC. It stays on the device; nothing is uploaded.
- The song plays through the page's own audio player in your headphones. It is **not** routed through the microphone chain, so it is never mixed into a take and **no effect, tone, dynamics or pitch setting was changed** by this feature. (If you sing on speakers instead of headphones, the song will bleed into the mic; use headphones.)
- **Start the song when I press Record** (on by default): the song starts with Record and stops with Stop. Each take notes which song it was sung to.
- **Lyrics guide**: paste words, or load a file. The current line is big, the previous and next lines are dim, and the line fills in gold word by word as the song plays, the same style as the video generator. Accepted lyrics: plain lines, `.lrc` (`[mm:ss.xx] words`), or the generator's `lyrics.json`.
- Plain words have no timing. Press **Tap to time the lyrics**, play the song and tap as each line starts, then **Save timings (.lrc)** to reuse them. **Spread evenly (rough)** is a quick approximation only.
- Code: `src/components/SingAlong.jsx`, `src/lib/singAlong.js`; 9 new tests in `tests/singAlong.test.js`.

### Sing along: how it was tested
| Check | Result |
| --- | --- |
| `npm test` | 58 / 58 pass (49 before plus 9 new for lyric parsing, line lookup, gold fill, tap timing, LRC round trip) |
| `npm run build` | passes (93 modules) |
| Real Chrome (headless, phone-width) with a fake microphone: load a song, paste timed lyrics, turn on mic, Record, Stop | song started with Record and stopped with Stop; lyric line filled in gold while playing; take recorded and labelled with the song; only console messages were 404s for static resources |

Not verified: Safari and Firefox, real headphones, a real full-length song, large lyric files, and how Tap to time feels on a phone. Takes still hold only the voice, not the song, and the song's own timing is not compensated for microphone latency.

## Practice tools (milestone 2c)
Five additions, all additive. None of them changes the effects, tone, dynamics or pitch-correction code or settings, and none of their sound goes into a recorded take.
- **Live note** (shows while the mic is on): the note you are singing, how many cents sharp or flat, and a bar with an in-tune zone. The target is the note the Warm-up is playing, otherwise the nearest note of the key chosen under Pitch correction. It reads the mic analyser with the same YIN detector as pitch correction (`src/lib/livePitch.js`), about 20 readings a second.
- **Count-in and click**: off by default. Pick tempo (50 to 180 BPM) and 1 to 8 beats; pressing Record plays the count (big numbers on screen) and recording starts on the beat. Optional click while recording. Turning the mic off during the count cancels it.
- **Loop a section** (in Sing along): Start here / End here on the practice song, or Loop this line when the lyrics are timed. Record starts from the loop start.
- **Compare two takes** (in Takes, once there are two): one play button and one position; A and B switch between takes at the same spot. Version: with effects, original, or tuned.
- **Warm-up**: key, scale, starting note, 1 or 2 octaves and speed; Play scale sings it up and back down as a reference tone, or Hold the starting note. The Live note card then shows how close you are.
- Click and tones play through a **separate** audio context (`src/lib/tonePlayer.js`), so they cannot enter the microphone chain. Use headphones: on speakers they will bleed into the mic and confuse the Live note.
- Code: `src/components/LivePitch.jsx`, `CountIn.jsx`, `WarmUp.jsx`, `TakeCompare.jsx`, `src/lib/practiceMath.js`, `livePitch.js`, `tonePlayer.js`; loop controls added to `SingAlong.jsx`; 9 new tests in `tests/practiceMath.test.js`.

### Practice tools: how they were tested
| Check | Result |
| --- | --- |
| `npm test` | 70 / 70 pass (61 before plus 9: live note and cents, scale sequences, beat times, loop jumps, live detector on 220/330/440 Hz at 44.1 and 48 kHz within 10 cents, silence and noise read as no pitch, smoother) |
| `npm run build` | passes |
| Real Chrome (headless, phone width), fake mic playing a steady E4 | Live note read E4, 0 cents; count-in of 3 beats at 180 BPM started recording after 1.26 s with 1, 2, 3 shown; turning the mic off mid-count cancelled it with no take made; Compare played A, switched to B at the same position (A paused, B playing); a 2.0 to 4.0 s loop kept the song between 2.1 and 3.9 s for 7 s; Warm-up set the Live note target to the scale note and cleared it on Stop; no console errors beyond static-resource 404s |

Not verified: Safari and Firefox; real headphones (the click and tones are only audible there); a real singing voice on the Live note (tested with a steady synthetic note only; vibrato, low voices and breathy notes are untested); whether the click is audible and in time on real hardware; Compare on takes of very different lengths.

## What it does not do (yet)
- No coaching.
- No conversational AI coach. That depends on which resources are already connected and has not been scoped.
- Takes are **not saved anywhere**: no Supabase upload, no storage writes, no RLS changes. They live in the browser tab and are gone on reload. Saving takes to the private bucket needs a separate, reviewed change.
- Corrected copies are **dry and mono**: effects (echo, reverb, EQ) are not re-applied to them yet.
- Tuning is **not live**: it is applied to a finished take. Real-time tuning while singing is not built.
- Voice only, one note at a time (a single voice). Chords, harmonies or music with a backing track will give wrong results.
- Formants move with the pitch, so large corrections (more than about 2 semitones) start to sound cartoonish. Normal corrections of a few tens of cents to a semitone are fine.
- The take is processed on the main browser thread. A 3-minute take took about 3.7 s to tune in Node and the page is unresponsive for that moment.
- The practice song, count-in click and warm-up tones are played alongside the take but are not recorded into it.
- Latency is not measured or compensated.

## Licensing and cost
No new dependencies were added. The room uses only standard browser APIs (Web Audio, getUserMedia, MediaRecorder) and code written for this repo. The reverb impulse response is generated in code, so no sample packs are involved. No paid services or API calls. The existing dependencies are open-source. Per the lockfile, everything that ships in the browser bundle is MIT, 0BSD (tslib) or BSD-3-Clause (wavesurfer.js); build-only tools are MIT, ISC, Apache-2.0 and CC-BY-4.0 (caniuse-lite, a data package that is not shipped). This is a manifest-level inventory, not a legal audit. MIT and BSD licences require keeping their copyright notices, so keep a third-party notices file with any public release.

## How it was tested
| Check | Result |
| --- | --- |
| `npm test` (Node built-in runner, 21 tests: DSP helpers, WAV encoder, engine wiring against a fake audio context) | 21 / 21 pass |
| Real Chrome (headless) with a fake microphone, driving the real React room and engine | records both takes, valid WAV download, mic released on turn off, no console errors |
| Effect accuracy with a 3 kHz test tone: flat chain / presence +6 dB / output -12 dB | +0.2 dB / +6.0 dB / -11.9 dB relative to the original |
| Echo at 600 ms | echo present (-19 dB) where the original is silent |
| Reverb 3 s, mix 0.6 | tail about -43 dB one second after the tone; silent with reverb off |
| Compression at maximum | about +1.5 dB louder than original on a steady tone (not a meaningful compression test; see below) |

### Milestone 2 test results
| Check | Result |
| --- | --- |
| `npm test` (49 tests: 35 from before plus 14 new for pitch maths, detection, scale snapping, correction curve, PSOLA and the whole tuning pipeline) | 49 / 49 pass |
| Pitch detector on pure tones 110 to 660 Hz at 44.1 and 48 kHz | within 5 cents |
| Pitch detector on a voice-like harmonic tone | no octave errors; within 8 cents per frame |
| Silence and noise | reported as unvoiced (no false pitch) |
| PSOLA shift of -100, -30, +30, +100 cents on a 220 Hz voice-like tone | result within 6 cents of the request; length unchanged; level within +/-1.9 dB |
| PSOLA with zero shift | waveform correlation above 0.98 with the input |
| Out-of-tune synthetic melody (notes 25 to 45 cents off), strength 1, instant | average distance from the notes 36 cents before, under 10 cents after; strength 0.5 lands in between; strength 0 changes nothing |
| 3-minute synthetic take at 48 kHz, tuned in Node | about 3.7 s |
| `npm run build` | passes (91 modules) |
| Real Chrome (headless) with a fake microphone playing an out-of-tune melody: record, Suggest key, Tune, download | key suggested correctly (C Major); tuned in 0.3 s; 36 cents before, 11 cents after; valid 16-bit mono WAV downloaded; pitch graph drawn; only console message was one 404 for a missing static resource |

## Not verified
- **Install and build:** Codex ran `npm install` and `npm run build` (Vite 5.4.21, 84 modules) and recorded the results in [VOCAL_ROOM_VALIDATION.md](VOCAL_ROOM_VALIDATION.md), and `package-lock.json` is now committed. I could not reproduce the build myself (registry blocked in my session), so treat it as reported by Codex. I did check that the lockfile matches `package.json` and that `npm test` still passes 21/21. The app shell, Lobby, sign-in and Supabase paths have still not been exercised at runtime.
- Only Chrome was tested. Firefox, Safari and mobile browsers are untested; Safari records in a different format (the WAV download should still work).
- Real singing, real headphones and real microphones were not tested. Compression was checked only for sanity on a steady tone, not on dynamic vocals. The fake microphone is a tone, not a voice.
- **How the corrected voice sounds has not been judged by a person.** The tests use synthetic tones and a synthetic melody, not a real voice. Real voices have breath, vibrato, consonants and sliding between notes, so the settings and the PSOLA output need a listening test on your real recordings before anyone relies on them.
- Pitch detection on real singing (low voices, whispery or noisy takes, quiet takes) is untested; the room shows the pitch graph so you can see whether it heard you correctly.
- How the effects *sound* has not been judged by a person. Preset values are starting points and need tuning by ear.
- Monitoring latency depends on the device and browser; USB or Bluetooth audio can add noticeable delay.

## Next
1. Test on real hardware following the checklist in VOCAL_ROOM_VALIDATION.md; tune presets by ear.
2. **Node 22 or newer** is required to install and build: the current `@supabase/supabase-js` and its sub-packages declare `node >=22`. Set this on the host that builds and deploys the app.
3. Listen to Tune on real recordings and report what sounds wrong (robotic, warbly, or notes snapping to the wrong place).
4. Milestone 3: coaching from local pitch and timing measurements of the original take.
