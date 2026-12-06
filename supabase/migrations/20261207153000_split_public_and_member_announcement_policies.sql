-- Keep anonymous announcement reads independent from private membership helpers.
-- Guests can read only public posts; authenticated members retain the approved-member rules.

drop policy if exists "announcements audience visibility" on public.announcements;
drop policy if exists "public announcements visible to visitors" on public.announcements;
drop policy if exists "announcements visible to approved members" on public.announcements;

create policy "public announcements visible to visitors"
  on public.announcements
  for select
  to anon
  using (audience = 'public');

create policy "announcements visible to approved members"
  on public.announcements
  for select
  to authenticated
  using (
    audience = 'public'
    or private.is_approved()
    or private.is_leader()
  );
