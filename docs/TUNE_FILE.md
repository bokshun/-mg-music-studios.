# Tune a vocal (file)

A lobby tool for tuning a vocal that was recorded somewhere else: a Suno vocal, a phone memo, a file from a customer.

- Choose a recording (one voice, no music, up to 6 minutes). It is opened and tuned on the device. Nothing is uploaded.
- The key and scale are guessed from the singing and filled in; they can be changed.
- Strength and retune speed work as in the Vocal Practice Room (natural: 0.6 to 0.8 and 80 to 200 ms; hard "robot" effect: 1 and 0).
- The result can be played next to the original, saved as a WAV, or sent to the Mixing Room.
- It uses the same code as the Vocal Practice Room (`tuneTake.js`, `pitchMath.js`, `pitchShift.js`). **The Vocal Practice Room is not changed.**

Limits (same as the Vocal Practice Room): one voice at a time, formants move with the pitch so big shifts sound unnatural, and it needs a clear, dry recording.

Checked in a headless browser with a synthetic vocal sung 30 to 40 cents off each note: the average distance from the nearest note went from 35 cents to 1 cent. Not checked: how it sounds on real voices, which needs a human listen.
