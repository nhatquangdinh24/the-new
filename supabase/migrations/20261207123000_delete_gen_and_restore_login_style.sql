
-- Role tags are the system's fixed catalogue. Leaders assign/revoke them per member,
-- but do not create, rename or delete the shared catalogue.
drop policy if exists "Leader manages role catalog" on public.roles;

-- Hard-delete one Gen and its room messages. Pins and member assignments cascade
-- from their existing foreign keys. This is intentionally Leader-only.
create or replace function public.delete_gen(p_gen_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not private.is_leader() then
    raise exception using errcode = '42501', message = 'Chỉ Leader mới được xóa Gen.';
  end if;

  if p_gen_id is null or not exists (
    select 1 from public.gens where id = p_gen_id
  ) then
    return false;
  end if;

  delete from public.chat_messages where gen_id = p_gen_id;
  delete from public.gens where id = p_gen_id;

  return found;
end;
$function$;

revoke all on function public.delete_gen(uuid) from public, anon;
grant execute on function public.delete_gen(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
