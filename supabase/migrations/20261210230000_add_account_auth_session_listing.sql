create or replace function public.get_my_auth_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  refreshed_at timestamptz,
  user_agent text,
  ip_address text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    s.refreshed_at::timestamptz,
    s.user_agent,
    host(s.ip),
    s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  from auth.sessions as s
  where s.user_id = (select auth.uid())
  order by s.refreshed_at desc nulls last, s.created_at desc;
$$;

revoke all on function public.get_my_auth_sessions() from public, anon;
grant execute on function public.get_my_auth_sessions() to authenticated;
