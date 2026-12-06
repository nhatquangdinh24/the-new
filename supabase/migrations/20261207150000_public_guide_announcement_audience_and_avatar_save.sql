-- Allow visitors, including unauthenticated users, to read the public solving guide.
-- Existing announcements remain member-only by default; authors choose the audience per post.

alter table public.announcements
  add column if not exists audience text not null default 'members';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.announcements'::regclass
      and conname = 'announcements_audience_check'
  ) then
    alter table public.announcements
      add constraint announcements_audience_check
      check (audience in ('public', 'members'));
  end if;
end $$;

drop policy if exists "announcements visible to approved" on public.announcements;
create policy "announcements audience visibility"
  on public.announcements
  for select
  to anon, authenticated
  using (
    audience = 'public'
    or (
      auth.uid() is not null
      and (private.is_approved() or private.is_leader())
    )
  );

drop policy if exists "solve methods public read" on public.solve_methods;
create policy "solve methods public read"
  on public.solve_methods
  for select
  to anon, authenticated
  using (true);

drop policy if exists "solve steps public read" on public.solve_steps;
create policy "solve steps public read"
  on public.solve_steps
  for select
  to anon, authenticated
  using (true);

drop policy if exists "algorithms approved read" on public.algorithms;
create policy "algorithms public read"
  on public.algorithms
  for select
  to anon, authenticated
  using (true);

grant select on table
  public.solve_methods,
  public.solve_steps,
  public.algorithms,
  public.announcements
to anon, authenticated;

grant select on table storage.objects to anon;

drop policy if exists "public guide and public announcement attachments readable" on storage.objects;
create policy "public guide and public announcement attachments readable"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'club-media'
    and (
      exists (
        select 1
        from public.algorithms a
        where a.attachments @> jsonb_build_array(jsonb_build_object('path', storage.objects.name))
      )
      or exists (
        select 1
        from public.announcements a
        where a.audience = 'public'
          and a.attachments @> jsonb_build_array(jsonb_build_object('path', storage.objects.name))
      )
    )
  );

notify pgrst, 'reload schema';
