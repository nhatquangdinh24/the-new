-- Leader succession: two-party approval, atomic role transfer, immutable audit history.
create unique index if not exists profile_roles_single_active_leader_idx
  on public.profile_roles (role_id)
  where role_id = 'leader';

create table if not exists public.leader_handover_requests (
  id uuid primary key default gen_random_uuid(),
  from_profile_id uuid not null references public.profiles(id) on delete restrict,
  to_profile_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'rejected', 'cancelled')),
  message text,
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  completed_at timestamptz,
  constraint leader_handover_different_people check (from_profile_id <> to_profile_id)
);

create index if not exists leader_handover_from_requested_idx
  on public.leader_handover_requests (from_profile_id, requested_at desc);
create index if not exists leader_handover_to_requested_idx
  on public.leader_handover_requests (to_profile_id, requested_at desc);
create unique index if not exists leader_handover_one_pending_per_leader_idx
  on public.leader_handover_requests (from_profile_id)
  where status = 'pending';

alter table public.leader_handover_requests enable row level security;
revoke all on public.leader_handover_requests from anon, authenticated;
grant select on public.leader_handover_requests to authenticated;

drop policy if exists "handover participants and leader can read" on public.leader_handover_requests;
create policy "handover participants and leader can read"
  on public.leader_handover_requests
  for select
  to authenticated
  using (
    from_profile_id = (select auth.uid())
    or to_profile_id = (select auth.uid())
    or (select private.is_leader())
  );

create or replace function public.get_leader_successor_candidates()
returns table (
  candidate_id uuid,
  username text,
  display_name text,
  avatar_url text,
  joined_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập.';
  end if;

  if not exists (
    select 1
    from public.profile_roles pr
    where pr.profile_id = v_actor and pr.role_id = 'leader'
  ) then
    raise exception using errcode = '42501', message = 'Chỉ Leader hiện tại mới được đề cử người kế nhiệm.';
  end if;

  return query
  select p.id, p.username, p.display_name, p.avatar_url, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.status::text = 'approved'
    and u.email_confirmed_at is not null
    and p.id <> v_actor
    and not exists (
      select 1 from public.profile_roles pr
      where pr.profile_id = p.id and pr.role_id = 'leader'
    )
    and not exists (
      select 1 from public.leader_handover_requests h
      where h.to_profile_id = p.id and h.status = 'pending'
    )
  order by lower(p.display_name), lower(p.username);
end;
$$;

create or replace function public.request_leader_handover(
  p_successor_id uuid,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_current_leader uuid;
  v_leader_count integer;
  v_request_id uuid;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập.';
  end if;
  if p_successor_id is null or p_successor_id = v_actor then
    raise exception using errcode = '22023', message = 'Người kế nhiệm không hợp lệ.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(1398030672, 1);

  select count(*) into v_leader_count
  from public.profile_roles
  where role_id = 'leader';
  select profile_id into v_current_leader
  from public.profile_roles
  where role_id = 'leader'
  limit 1;

  if v_leader_count <> 1 or v_current_leader <> v_actor then
    raise exception using errcode = '42501', message = 'Chỉ Leader duy nhất đang nắm quyền mới được tạo đề nghị bàn giao.';
  end if;

  if not exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = p_successor_id
      and p.status::text = 'approved'
      and u.email_confirmed_at is not null
  ) then
    raise exception using errcode = '22023', message = 'Người được chọn phải có tài khoản đã xác minh email và được duyệt hoạt động.';
  end if;

  insert into public.leader_handover_requests (
    from_profile_id, to_profile_id, message
  )
  values (
    v_actor,
    p_successor_id,
    nullif(left(btrim(coalesce(p_message, '')), 500), '')
  )
  returning id into v_request_id;

  insert into public.activity_logs (actor_id, action, target_type, target_id, details)
  values (
    v_actor,
    'leader_handover_requested',
    'leader_handover',
    v_request_id::text,
    jsonb_build_object('request_id', v_request_id, 'successor_id', p_successor_id)
  );

  return jsonb_build_object('request_id', v_request_id, 'status', 'pending');
end;
$$;

create or replace function public.respond_to_leader_handover(
  p_request_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request public.leader_handover_requests%rowtype;
  v_current_leader uuid;
  v_leader_count integer;
  v_deleted integer;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập.';
  end if;
  if p_accept is null then
    raise exception using errcode = '22023', message = 'Thiếu lựa chọn xác nhận.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(1398030672, 1);

  select * into v_request
  from public.leader_handover_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy đề nghị bàn giao.';
  end if;
  if v_request.to_profile_id <> v_actor then
    raise exception using errcode = '42501', message = 'Chỉ người được đề cử mới có thể xác nhận đề nghị này.';
  end if;
  if v_request.status <> 'pending' then
    raise exception using errcode = '55000', message = 'Đề nghị này đã được xử lý hoặc đã hết hiệu lực.';
  end if;

  if not p_accept then
    update public.leader_handover_requests
    set status = 'rejected', responded_at = now()
    where id = v_request.id;

    insert into public.activity_logs (actor_id, action, target_type, target_id, details)
    values (
      v_actor,
      'leader_handover_rejected',
      'leader_handover',
      v_request.id::text,
      jsonb_build_object('request_id', v_request.id, 'from_leader_id', v_request.from_profile_id)
    );

    return jsonb_build_object('request_id', v_request.id, 'status', 'rejected');
  end if;

  select count(*) into v_leader_count
  from public.profile_roles
  where role_id = 'leader';
  select profile_id into v_current_leader
  from public.profile_roles
  where role_id = 'leader'
  limit 1;

  if v_leader_count <> 1 or v_current_leader <> v_request.from_profile_id then
    raise exception using errcode = '55000', message = 'Quyền Leader đã thay đổi; đề nghị bàn giao này không còn hợp lệ.';
  end if;

  if not exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = v_actor
      and p.status::text = 'approved'
      and u.email_confirmed_at is not null
  ) then
    raise exception using errcode = '42501', message = 'Tài khoản người kế nhiệm chưa đủ điều kiện hoạt động.';
  end if;

  delete from public.profile_roles
  where profile_id = v_request.from_profile_id and role_id = 'leader';
  get diagnostics v_deleted = row_count;
  if v_deleted <> 1 then
    raise exception using errcode = '55000', message = 'Không thể xác nhận quyền Leader hiện tại; giao dịch đã bị hủy.';
  end if;

  insert into public.profile_roles (profile_id, role_id, assigned_by)
  values (v_request.to_profile_id, 'leader', v_request.from_profile_id);

  delete from public.profile_roles
  where profile_id = v_request.to_profile_id and role_id = 'unclassified';

  update public.leader_handover_requests
  set status = 'completed', responded_at = now(), completed_at = now()
  where id = v_request.id;

  insert into public.activity_logs (actor_id, action, target_type, target_id, details)
  values (
    v_actor,
    'leader_handover_completed',
    'leader_handover',
    v_request.id::text,
    jsonb_build_object(
      'request_id', v_request.id,
      'previous_leader_id', v_request.from_profile_id,
      'new_leader_id', v_request.to_profile_id
    )
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'status', 'completed',
    'previous_leader_id', v_request.from_profile_id,
    'new_leader_id', v_request.to_profile_id
  );
end;
$$;

create or replace function public.cancel_leader_handover(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request public.leader_handover_requests%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(1398030672, 1);

  select * into v_request
  from public.leader_handover_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy đề nghị bàn giao.';
  end if;
  if v_request.from_profile_id <> v_actor then
    raise exception using errcode = '42501', message = 'Chỉ Leader đề nghị mới có thể rút lại đề nghị.';
  end if;
  if v_request.status <> 'pending' then
    raise exception using errcode = '55000', message = 'Đề nghị này đã được xử lý.';
  end if;

  update public.leader_handover_requests
  set status = 'cancelled', responded_at = now()
  where id = v_request.id;

  insert into public.activity_logs (actor_id, action, target_type, target_id, details)
  values (
    v_actor,
    'leader_handover_cancelled',
    'leader_handover',
    v_request.id::text,
    jsonb_build_object('request_id', v_request.id, 'successor_id', v_request.to_profile_id)
  );

  return jsonb_build_object('request_id', v_request.id, 'status', 'cancelled');
end;
$$;

revoke all on function public.get_leader_successor_candidates() from public, anon;
revoke all on function public.request_leader_handover(uuid, text) from public, anon;
revoke all on function public.respond_to_leader_handover(uuid, boolean) from public, anon;
revoke all on function public.cancel_leader_handover(uuid) from public, anon;
grant execute on function public.get_leader_successor_candidates() to authenticated;
grant execute on function public.request_leader_handover(uuid, text) to authenticated;
grant execute on function public.respond_to_leader_handover(uuid, boolean) to authenticated;
grant execute on function public.cancel_leader_handover(uuid) to authenticated;

comment on table public.leader_handover_requests is
  'Audit trail for two-party Leader succession requests. A completed row records the outgoing and incoming Leader.';
