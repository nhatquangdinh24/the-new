alter table public.announcement_comments
  add column if not exists parent_comment_id uuid null
  references public.announcement_comments(id) on delete cascade;

create index if not exists announcement_comments_parent_idx
  on public.announcement_comments(parent_comment_id);

drop policy if exists "author edits own comments" on public.announcement_comments;
create policy "author edits own comments"
  on public.announcement_comments
  for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
