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
