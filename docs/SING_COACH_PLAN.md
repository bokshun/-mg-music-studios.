# Sing Coach: plan

**Status:** plan only, no code. Draft for review.

## The idea
You sing along to a real song. The room listens to your voice, compares it to the **original singer's voice** from that song, note by note, and coaches you on how to reach that level: where you went sharp or flat, where you came in late, where to breathe.

## What we already have (reuse, do not rebuild)
- **Split a song** (`stemSplit.js`, `stemRunner.js`): separates the vocal from the music. The vocal stem is the target; the music-only stem is what you hear while you sing.
- **Pitch reading** (`pitchMath.js`: `trackPitch`, `yinDetect`, `freqToMidi`, `centsBetween`; `livePitch.js`): turns audio into a pitch line.
- **Sing along + lyrics timing** (`singAlong.js`): lines with start and end times.
- **Count-in, warm-up, take compare** in the Vocal Room, and the tone player.

## How it works
1. **Target.** Run the pitch tracker over the song's vocal stem. Result: a list of notes (start, end, note) and rests. Rests longer than about 0.4 s become **breath marks**.
2. **Sing.** The music-only stem plays in headphones. The mic is read live. Every frame, your pitch is compared to the target at the same song time.
3. **Compare** (all pure maths, tested in Node):
   - Pitch error in cents against the target note, forgiving by whole octaves (a low voice singing an octave down still counts, and is told so).
   - In tune = within 50 cents. Also track the average lean (sharp or flat) and the drift at the ends of notes.
   - Timing: how late or early each note starts. A calibration step (a clap test) measures the phone/computer delay so it is not blamed on the singer.
4. **Coach.** After each line and at the end, plain-words tips from rules, not guesses:
   - "Line 3: about 30 cents flat on the long notes. Aim a little higher and hold it steady."
   - "You start notes a little late. Breathe at the mark, then come in on the beat."
   - "Your voice sits an octave below the singer. That's fine, or try the higher key shown."
   - A score per line and for the song. Numbers plus a simple bar; the wording stays kind.
5. **Practice this line.** Loop one line slowly, play the target note, show your line over it, and try again until it turns green.

## Screen
A pitch ribbon: the singer's line in gold, yours drawn live over it, the lyric line underneath (Sing along already highlights it), breath marks as small dots. After the song: a list of lines with a colour and one tip each.

## Milestones (small, testable, each its own draft)
1. **Maths:** note segmentation, octave-forgiving comparison, timing and drift scoring, tip rules. Tests with synthetic singers (in tune, flat, sharp, late, an octave low).
2. **Target from a vocal stem:** load the stem from Split a song (or a file) and build the note list.
3. **Live ribbon:** show target versus your voice while the music-only stem plays.
4. **Line report and Practice this line loop.**
5. **Coaching tips** from the rules, with a calibration step.
6. **Hand-off:** one button from Split a song to Sing Coach with the stems already loaded.

## Risks and answers
- **Stem quality.** Separation leaves bleed, so some target frames are noisy. Ignore low-confidence frames and smooth the line. Songs with harmonies or heavy effects on the voice will score less reliably; say so on screen.
- **Speaker leakage.** Headphones are required, or the mic hears the song. The room checks and says so.
- **Delay.** Calibration step (above).
- **Copyright and privacy.** Songs and stems stay on the person's device. Only code goes in the public repo.
- **No new paid services.** All in the browser. An AI-written pep talk could be added later as an optional step, but is not needed.
- **Not tested on real voices yet.** Milestone 1 is judged on synthetic singers; the real test is Chris and a few songs.

## Decisions for Chris
1. Show scores as numbers, as stars, or just colours and tips?
2. Should a customer's Coach results be private to them, or can they share a clip?
3. Start with the Split a song hand-off (milestone 6 first) or build the maths first? Recommended: maths first.
