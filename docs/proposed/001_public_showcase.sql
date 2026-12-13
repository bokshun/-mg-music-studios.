-- PROPOSED ONLY. NOT APPLIED. Review with Chris and Codex before anyone runs this.
-- Adds a public showcase beside the existing private tables. Does not touch mgp_projects, mgp_assets,
-- mgp_deliverables, their policies, or the private bucket mgp-assets.

-- 1. Who may publish. Add Chris's user id by hand after review (insert into public.mgp_admins values ('<his auth user id>')).
create table if not exists public.mgp_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.mgp_admins enable row level security;
-- Admins may see only their own admin row. Nobody can add admins from the app.
create policy "admins read own row" on public.mgp_admins for select to authenticated using (user_id = auth.uid());

-- 2. The public showcase: only fields that are safe to show everyone.
create table if not exists public.mgp_showcase (
  id uuid primary key default gen_random_uuid(),
  source_project_id uuid references public.mgp_projects(id) on delete set null,
  title text not null,
  creator_name text not null default '',
  blurb text not null default '',
  cover_path text,           -- path inside bucket mgp-public
  preview_audio_path text,   -- path inside bucket mgp-public (preview quality only)
  published_at timestamptz not null default now()
);
alter table public.mgp_showcase enable row level security;

-- Anyone, signed in or not, can read the showcase.
create policy "showcase is public to read" on public.mgp_showcase for select to anon, authenticated using (true);
-- Only admins can add, change or remove items.
create policy "admins add showcase" on public.mgp_showcase for insert to authenticated
  with check (exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()));
create policy "admins change showcase" on public.mgp_showcase for update to authenticated
  using (exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()));
create policy "admins remove showcase" on public.mgp_showcase for delete to authenticated
  using (exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()));

-- 3. Public storage bucket (separate from the private mgp-assets bucket).
insert into storage.buckets (id, name, public) values ('mgp-public', 'mgp-public', true) on conflict (id) do nothing;
-- Public buckets serve files by address; listing and writing are limited to admins below.
create policy "admins write public bucket" on storage.objects for insert to authenticated
  with check (bucket_id = 'mgp-public' and exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()));
create policy "admins change public bucket" on storage.objects for update to authenticated
  using (bucket_id = 'mgp-public' and exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()));
create policy "admins delete public bucket" on storage.objects for delete to authenticated
  using (bucket_id = 'mgp-public' and exists (select 1 from public.mgp_admins a where a.user_id = auth.uid()));
