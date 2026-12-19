# Collabs Room (milestone 1)

The guided song path from `docs/SONG_MAKER.md`, built as one room in the lobby.

## What it does now
1. Name the song and pick a style (Cha-cha, Rap, Island, Dancehall). That loads a starter beat and tempo.
2. Type, paste or load the words (.txt). The draft (name, words, style) is kept in this browser only.
3. "Open the beat maker" opens the Create room with that beat; "Use this beat in my song" returns to the Collabs Room.
4. "Send the beat to the Mixing Room" renders 16 bars and adds it there as a track named "<song> - Beat". Record in the Vocal Practice Room and add the take in the Mixing Room.

## Not built yet
- Sending the recorded take back to the Mixing Room automatically, and showing the words in the Vocal Room (the Vocal Room code is unchanged on purpose).
- Saving drafts to the private cloud library; two or more people in one room.

## Rules kept
No Vocal Room effect, tone, dynamics or pitch code was touched. No database, storage or paid-service change.

## Read the words from a song (added)
In step 2 the person can load a song from elsewhere. Optionally the voice is separated first (the Split a song model), then a free speech model (Whisper base via `@huggingface/transformers`, Apache-2.0, about 80 MB, cached in the browser) writes a rough first draft of the words. The person edits it and chooses "Use these words" or "Add below my words". Repeated-line runaways are trimmed. Nothing is uploaded; it all runs on the device.

Untested here: the real model run (huggingface.co is blocked in the build sandbox), speed on a real phone, and accuracy on singing. Expect a draft to fix, not a finished lyric sheet. Chamorro is not a supported language, so words in Chamorro will need typing.
