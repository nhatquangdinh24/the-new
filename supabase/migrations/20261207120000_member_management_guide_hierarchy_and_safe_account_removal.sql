-- Guide hierarchy: allow a step to contain nested steps.
alter table public.solve_steps
  add column if not exists parent_step_id uuid
  references public.solve_steps(id) on delete cascade;

create index if not exists solve_steps_parent_step_id_idx
  on public.solve_steps(parent_step_id);

-- The final Layer by Layer stage now contains four separately addressable sub-steps.
insert into public.solve_steps (method_id, parent_step_id, name, description, sort_order)
select 'lbl', parent.id, child.name, child.description, child.sort_order
from public.solve_steps parent
cross join (values
  ('Dấu cộng vàng', 'Tạo dấu cộng trên mặt vàng, chưa cần khớp màu các cạnh bên.', 1),
  ('Khớp màu cạnh vàng', 'Xoay tầng trên để màu cạnh bên trùng với màu tâm của bốn mặt bên.', 2),
  ('Đưa góc vàng về đúng vị trí', 'Đưa từng viên góc vàng về đúng vị trí theo ba màu, chưa cần đúng hướng.', 3),
  ('Lật góc sai', 'Xoay đúng hướng các góc vàng để hoàn thiện tầng cuối.', 4)
) as child(name, description, sort_order)
where parent.id = 'f78dbcaa-85a1-4f75-81bf-626eaffec339'
  and not exists (
    select 1 from public.solve_steps existing
    where existing.parent_step_id = parent.id and existing.name = child.name
  );

-- Preserve public content when its author account is deleted.
alter table public.algorithms alter column author_id drop not null;
alter table public.algorithms drop constraint if exists algorithms_author_id_fkey;
alter table public.algorithms add constraint algorithms_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

alter table public.announcements alter column author_id drop not null;
alter table public.announcements drop constraint if exists announcements_author_id_fkey;
alter table public.announcements add constraint announcements_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

alter table public.announcement_comments alter column author_id drop not null;
alter table public.announcement_comments drop constraint if exists announcement_comments_author_id_fkey;
alter table public.announcement_comments add constraint announcement_comments_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

alter table public.chat_messages alter column author_id drop not null;
alter table public.chat_messages drop constraint if exists chat_messages_author_id_fkey;
alter table public.chat_messages add constraint chat_messages_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

-- Keep the succession audit trail while removing references to a deleted member.
alter table public.leader_handover_requests
  alter column from_profile_id drop not null,
  alter column to_profile_id drop not null;
alter table public.leader_handover_requests drop constraint if exists leader_handover_requests_from_profile_id_fkey;
alter table public.leader_handover_requests add constraint leader_handover_requests_from_profile_id_fkey
  foreign key (from_profile_id) references public.profiles(id) on delete set null;
alter table public.leader_handover_requests drop constraint if exists leader_handover_requests_to_profile_id_fkey;
alter table public.leader_handover_requests add constraint leader_handover_requests_to_profile_id_fkey
  foreign key (to_profile_id) references public.profiles(id) on delete set null;

-- Only Leaders may edit the role/tag catalogue.
drop policy if exists "Leader manages role catalog" on public.roles;
create policy "Leader manages role catalog"
  on public.roles for all to authenticated
  using (private.is_leader())
  with check (private.is_leader());

-- Called only by the service-role Edge Function after it authenticates a Leader.
-- Clearing Storage ownership keeps attachments in existing posts available while
-- allowing Supabase Auth to remove the account.
create or replace function public.prepare_member_account_deletion(
  p_user_id uuid,
  p_actor_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_user_id is null or p_actor_id is null or p_user_id = p_actor_id then
    raise exception using errcode = '22023', message = 'Tài khoản cần xóa không hợp lệ.';
  end if;

  if not exists (
    select 1 from public.profile_roles
    where profile_id = p_actor_id and role_id = 'leader'
  ) then
    raise exception using errcode = '42501', message = 'Chỉ Leader mới có quyền xóa tài khoản.';
  end if;

  if exists (
    select 1 from public.profile_roles
    where profile_id = p_user_id and role_id = 'leader'
  ) then
    raise exception using errcode = '42501', message = 'Không thể xóa tài khoản Leader.';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    return false;
  end if;

  update storage.objects
  set owner_id = null,
      owner = null
  where bucket_id = 'club-media'
    and (owner_id = p_user_id::text or owner = p_user_id);

  return true;
end;
$function$;

revoke all on function public.prepare_member_account_deletion(uuid, uuid) from public, anon, authenticated;
grant execute on function public.prepare_member_account_deletion(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
