# Two sections: Public and Private (DRAFT PROPOSAL, nothing applied)

Chris's rule: there are **always two sections**. One is **public**, for visitors and customers. The other is **private**, only his, and nobody else can ever see it.

Status: a plan plus a proposed SQL file for review. **No database, storage or app change has been made.** Production row-security and storage changes need Chris's approval and a review first.

## What exists today (read only check, 2026-12-13)
- `mgp_projects`, `mgp_assets`, `mgp_deliverables` have row security on. Every rule lets a signed-in person see and change only their own rows (`owner_id = auth.uid()`). Storage bucket `mgp-assets` works the same way: only the first folder, named after the person's own user id.
- No public access of any kind. So today **everything is private to its owner**. Chris's own work is already private to his account, and a customer's work is private to theirs.
- Missing: a **public section** that visitors can see.

## Proposed model
1. **Private (default, already built).** Each account's own library. Chris's account is "Bokshun private". Nothing here is visible to anyone else. Customers get the same thing for their own accounts.
2. **Public showcase (new).** A separate set of tables and a separate storage bucket holding only what Chris chooses to publish (title, creator, short blurb, cover art, an audio preview). Visitors can read it without logging in. Only Chris (an "admin") can add, change or remove items.
3. **Publishing is a copy, not a switch.** Publishing a project copies only the chosen public fields into the showcase. The private project (lyrics, story notes, rights notes, pipeline, original files) is never exposed, even by mistake, because the public tables do not contain those columns. Unpublishing deletes the copy.

Why a copy instead of a "public" flag on `mgp_projects`: a flag would make every column of that row readable, including lyrics and notes. A separate public table cannot leak what it does not have.

## What the app would do (later, after approval)
- Lobby shows two clearly labelled sections: **My private studio** (only when signed in) and **Public showcase** (open to everyone).
- A "Publish to showcase" button on a project, visible to the admin only.
- Customers see the public showcase and their own private library. They never see Chris's private section, and Chris's account does not get a cross-account view of customer work unless he asks for one.

## Review checklist before anything is applied
- [ ] Chris approves the model above.
- [ ] Chris's user id is added as the first admin (`mgp_admins`) by hand.
- [ ] Reviewed with the Supabase security advisor afterwards (also turn on leaked-password protection in the dashboard).
- [ ] Test with two real accounts: the second account must not see the first account's private projects or files, and must be able to read the showcase.
- [ ] Public bucket holds only preview-quality audio and cover art, never originals.

The proposed SQL is in `docs/proposed/001_public_showcase.sql`. It is **not** a migration: nothing runs it.
