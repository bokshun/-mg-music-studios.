# The objective (read this before building or changing anything)

Everything in MG Music Studios is built **for the end goal, not as a temporary piece**:

1. **One live studio on Chris's own website**, running around the clock, on a Marianas Grown address (no ChatGPT in the link). It works when Chris's PC is off, from any device, logged in or out.
2. **Everything lives in Supabase** (songs, projects, files, beats), so anyone can log in from anywhere and pick up where they left off.
3. **Always two sections:** a **public** side for visitors and customers, and a **private** side only Chris can see. Plus **invite-only shared rooms** where people make music together.
4. **One-stop shop:** recording, mixing, creating music, release and more, all together in the one studio.
5. **Always up to date with the live site.** What is approved on `main` is what is live. No separate copies, no throwaway versions. Every new piece is built inside the real studio code so it goes live with the rest.
6. A visible note tells visitors the site is continuously improving.

## How we build, every time
- Build it as a permanent part of the studio, in this repo, on a branch, as a draft pull request. Nothing is merged or deployed until Chris says so.
- Store data in a form that can be saved to Supabase and shared live later (plain data, versioned).
- Keep the public/private split in mind for anything that stores or shows data.
- Do not change the Vocal Room effects, tones, dynamics or pitch code.
- Say plainly what was tested and what was not.

## Open item: "always updating to live"
Today the live studio is published by hand (Codex or Xcode, on ChatGPT Sites). To make `main` and the live site always match, the studio needs an automatic publish step (every approved merge publishes) on a Marianas Grown address. That is a hosting decision for Chris and Codex. Nothing here sets it up.
