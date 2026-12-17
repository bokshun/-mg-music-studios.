# Sing Coach: scoring maths (milestone 1)

Pure code, no screen yet. `src/lib/coachMath.js`, tested in `tests/coachMath.test.js` with pretend singers.

## Decisions from Chris
- Live colour on each note: **green** on the note, **yellow** a little far, **red** way out. Stars at the end of each line. A number can be tucked in for anyone who wants it.
- Results are **private by default**. A customer can choose to share a clip.

## What it does
- `segmentNotes`: the original singer's pitch line (from `trackPitch`) becomes notes. `breathMarks`: rests of 0.4 s or more.
- `foldedCents`: error against the target in cents, ignoring whole octaves (singing an octave lower is not wrong).
- Colours: green within 50 cents, yellow within 120, red beyond. `liveGrade` gives the live colour for one reading.
- `compareTake`: per note, the typical sharp/flat lean, drift at the end of the note, how late or early it started, and whether it was missed. A latency value is subtracted so a slow device is not blamed on the singer.
- Scores: 100 within 15 cents, falling straight to 0 at 150. Stars 0 to 5 (90, 80, 70, 50, 25). Lines are weighted by how long the notes are.
- `coachTips`: at most two plain-words tips per line (flat, sharp, octave, sag, creep, late, early, not picked up, or praise).
- `medianOffset`: the delay calibration, from expected and heard beat times.

## Checks run
Synthetic singers: on the notes with vibrato (green, 5 stars), 80 cents flat (yellow, "flat"), 200 cents sharp (red), an octave low (green, told so), silence (missed, 0 stars), 0.3 s late, a whole take 0.2 s delayed (cancelled by latency), notes that sag. `npm test` 98 pass.

## Not checked
Real voices and real song stems. The thresholds (50 and 120 cents, the 0.15 s lateness) are first guesses to tune with Chris singing.

## Next
Milestone 2: build the note list from a vocal stem or file. Milestone 3: the live colour ribbon.

---

# Milestone 2: the singer's notes from a vocal file

`src/lib/coachTarget.js` (`buildTarget`, `targetQuality`, `checkTargetLength`) and an early **Sing Coach** screen (`CoachRoom.jsx`, Lobby button "🏆 Sing Coach (early)").

- Load the original singer's voice on its own (the vocal stem from Split a song, or any vocal file, up to 8 minutes). The file stays on the device.
- It shows the notes found, places to breathe, range, length and a piano-roll picture, plus a plain-words quality message: none found, only a little, "very busy" (probably music bleed or heavy effects), or looks good.
- No singing or scoring yet. Live colours come next.

Checks: pretend melody gives C4, E4, G4, D4 with one breath mark and range C4 to G4; silence and tiny clips are handled; in headless Chrome a pretend vocal file loads and draws, a steady tone is flagged as "only a little singing". `npm test` 101 pass. Not checked: a real split vocal from a real song.

Stacked on the scoring maths PR (base `feature/sing-coach-math`).

---

# Milestone 3: live colours while you sing

`src/lib/coachLive.js` (pure: `liveFrame`, `displayMidi`, `buildSingerTrack`, `phrasesFromBreaths`, `coachReport`) and the live **Sing Coach** screen.

- Load the original vocal, and optionally the music without the singer (plays while you sing). Optional "Hear the original singer too".
- Headphones on, press Start. The mic is read 20 times a second. The screen shows green (on the note), yellow (a little off), red (way off), "Your turn", or "Rest", and draws your voice as coloured dots over the singer's notes. Whole octaves are forgiven.
- At the end: stars for the song, and for each phrase (a phrase ends where the original singer breathes) stars plus up to two plain tips.
- "Delay adjust" (default 100 ms) so a slow phone or Bluetooth headphones are not blamed on the singer. A proper calibration step is later.
- Everything runs on the device; nothing is uploaded.

Checks: pure maths tests with pretend singers (`tests/coachLive.test.js`); headless Chrome with a fake microphone singing a steady C4: green on the C4 note, red on the others, results with stars and tips, early Stop works, no console errors. `npm test` 107 pass.

Not checked: a real voice, a real song, a phone, Bluetooth delay. Cutoffs are first guesses.

Stacked on the singer's-notes PR (base `feature/sing-coach-target`).

---

# Milestone 4: words, your voice recorded alone, and the hand-off to the Mixing Room

- **Words (optional):** paste the lyrics (or timed LRC lyrics). The current line lights up as the song plays and the next line shows below. Plain lyrics are matched to the phrases when the counts agree, otherwise spread along the stretch where the original singer sings (`placeLyrics`).
- **Only your voice is recorded** while the song plays in your headphones. After the song you get a player, **Save WAV**, and **Send to Mixing Room**.
- **Send to Mixing Room** sends your take and, if loaded, the music-only version as two tracks, both at 44.1 kHz stereo and trimmed so they line up (`coachTake.js`, `takeTrimSeconds`). The Delay adjust setting is used for the trim, so if the take sounds early or late there, change it and sing again.
- The "Hear the original singer too" guide option was already in the live screen.

Checks: `npm test` 109 pass. Headless Chrome with a fake microphone: lyrics lit up line by line, a 6.65 s voice-only take came back, results shown, and "My vocal take" plus the music arrived as tracks in the Mixing Room, no console errors.

Not checked: a real voice or song, phones, Bluetooth delay, and whether the take lines up sample-for-sample with the music on real devices (the delay setting exists for that). Real song lyrics are never stored in the repo.

Stacked on the live-colours PR (base `feature/sing-coach-live`).

---

# Milestone 5: Split a song sends straight to the coach, and corded earphones

- After **Split a song** finishes (in the Mixing Room), a new button **"🏆 Sing along with the coach"** opens the Sing Coach with the singer's voice and the music-only version already loaded. Nothing is saved or uploaded. (`SplitSong.jsx` `onCoach`, `MixingRoom.jsx` `onOpenCoach`, `App.jsx`, `CoachRoom.jsx` `incoming`.)
- The Sing Coach now says, at the top: **use corded earphones, not Bluetooth**. Bluetooth adds delay, so singing looks late and the take will not line up. Studio preference from Chris. The Delay adjust note says the same.

Checks: `npm test` 109 pass, build OK. Headless Chrome with pretend split tracks handed to the coach: notes found (C4 to G4), both files named, note shown, a take recorded and sent on with the music. No console errors.

Not checked: the real button after a real split (the AI model cannot be downloaded in the test environment), and the same note in the Vocal Room and Voice Changer. Still to do: a one-tap delay test.

Stacked on the words/take PR (base `feature/sing-coach-take`).
