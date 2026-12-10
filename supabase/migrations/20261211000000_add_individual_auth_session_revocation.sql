create or replace function public.revoke_my_auth_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_session_id uuid;
  v_deleted integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  v_current_session_id := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  if p_session_id is null or p_session_id = v_current_session_id then
    raise exception 'Cannot revoke the current session from this action';
  end if;

  delete from auth.sessions
  where id = p_session_id
    and user_id = auth.uid();

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.revoke_my_auth_session(uuid) from public, anon;
grant execute on function public.revoke_my_auth_session(uuid) to authenticated;
