# Song Maker (plan, draft)

Chris's idea (13 Dec): "let's create our own", not copy Suno. A guided way to make a song inside the studio, using only what the studio already has plus free tools.

## What it is
One guided path through the existing rooms:

1. **Pick a style.** Cha-cha, Rap, Island, Dancehall (the starter beats already in the Create room). Tempo and key come with the style.
2. **Write lyrics.** Plain text box, with sections (Verse, Chorus). Private by default (see `WORKSPACES.md`).
3. **Beat.** Opens the Create room with the chosen starter, ready to change.
4. **Record.** Opens the Vocal Practice Room with the beat as the backing track and the lyrics on screen (the gold Sing along guide).
5. **Mix.** Sends the beat and the vocal to the Mixing Room as two tracks. Optional "Split a song" for any reference track.
6. **Save.** Private library first. Publishing to the public showcase stays a separate, admin-only step.

## What it is not
It does not generate sung vocals or full songs with AI. That needs a trained model or a paid service (for example Suno), and is not free. If Chris wants it, a later and separate decision: connect the studio to Suno with his own account. Costs and credits need his exact approval first.

## Small milestones
1. A "Make a song" screen: pick a style, type lyrics, save the draft (private).
2. Hand-off: beat from Create to Vocal Room as a backing track.
3. Hand-off: vocal take plus beat to the Mixing Room.
4. Save the finished song to the private library.
5. Later: shared rooms (invite only) so Chris can make a song with someone live.

## Rules that apply
- Built for the live site: lands in main, then published (see `OBJECTIVE.md`).
- Do not change the Vocal Room effects, tones, dynamics or pitch code.
- Lyrics and songs stay private by default. Nothing of Chris's own songs or lyrics goes in the public GitHub repo.
- No new paid services or dependencies without approval.

## Open questions for Chris
- Which starter styles matter most? (He mentioned the Guam/island sound and the early cha-cha, rap and one more.)
- Should lyrics be able to come in from a Suno song's lyrics, pasted by hand?
- Start with milestone 1, or hand-offs first?
