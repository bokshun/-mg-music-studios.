# Create Music room

Read `docs/OBJECTIVE.md` first. This room is a permanent part of the studio, not a demo.

## Goal
The same power as a full beat maker (patterns, a song timeline, channel rack, piano roll, mixer, sample packs, plugins), but **simple, like GarageBand**. Chris's words: everything that is in the advanced app now should stay, just easier.

## Version 1 (this pull request)
- Drum pads (kick, snare, hi-hat, clap), a 16-step beat grid, a bass track and a keys track.
- Tempo (default 96 BPM), key (minor), per-track volume and mute, "Dancehall starter" preset, Save beat as WAV.
- All sounds are made by the browser (no files to download). Everything stays on the device.
- A beat is plain, versioned data (`format: 1`), ready to be saved to Supabase and sent live in a shared room.

## Plan to reach the full feature set (each step is its own draft PR)
1. **Patterns and Song:** several named patterns and a timeline that arranges them (the "playlist"), with loop on/off and a 10-track timeline.
2. **Sounds:** a sample browser for packs (such as the 808 kit), dropped onto a channel; add channels with "+ Channel". Sample files stored per account in Supabase Storage.
3. **Piano roll:** note-by-note editing, with velocity.
4. **Mixer:** per-channel and master volume, pan, mute, solo, and effects (reuse the studio's existing effects code, unchanged).
5. **Record:** sing or play over the beat (shares the Vocal Room recording code, unchanged) and send takes to the Mixing Room.
6. **Save and open:** beats saved to the Supabase library, private by default (see `docs/WORKSPACES.md`); publish to the public showcase.
7. **Shared rooms:** invite-only, live changes through Supabase Realtime (see `docs/WORKSPACES.md`).
8. **Simple by default:** a simple view shows the basics; an Advanced view reveals the rest, so nothing is lost.

## Not in version 1
Saving, shared rooms, samples, piano roll, song timeline, recording. Tested: unit tests for the beat rules, and a real headless Chrome run at phone width (play, stop, tempo change while playing, mute, save WAV with no clipping). Not tested: real speakers or headphones, Safari, Firefox, long sessions.

## Update 16 Dec: loop grid (GarageBand style) and more sounds
The Create room now opens on a **loop grid**: rows are Drums, Bass and Keys, squares are loops. Tap a square to start it on the next bar, tap again to stop, use the arrows under the grid to start a whole column, tap an empty square to pick a loop. The earlier editor is kept: "Edit the notes (step editor)" opens whatever is playing with all its drum pads, steps, notes, mute and volume.

New built-in sounds (all made in the browser, no sample files): an **808 kit** (long deep kick), **808 bass**, upright bass, ukulele-style pluck, bell and pad. The grid comes pre-filled with eight loops per part (Cha-cha, Rap, Island, Dancehall, then 808 and other-sound versions).

Not built yet: Chris's own 808 sample packs (the OpenStudio kits). Those are files that must come from him and stay in his private storage, not in this public repo. Also not built: a keyboard you play, an automatic drummer, recording into a row, saving the grid to the private library, shared rooms.

## More instruments, echo and reverb (loop grid)

- Tap a row name (Drums, Bass, Keys) for the full list of loops and sounds for that part: congas, shaker, cowbell, rimshot, synth and sub bass, piano, electric piano, organ, steel drum, marimba, strings, synth lead and DJ scratches. All sounds are made by the browser, so there are no sample files to license or download.
- Echo and Reverb sliders sit above the grid. The echo repeats every dotted eighth note, so it stays in time when the tempo changes. Both are heard live and are included when the loop is saved as a WAV (the file gets a few extra seconds so the tails are not cut off).
