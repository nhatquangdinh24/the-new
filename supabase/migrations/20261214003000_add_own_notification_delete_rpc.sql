create or replace function public.delete_my_member_notification(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_deleted integer;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập để xóa thông báo.';
  end if;

  update public.member_notifications
  set deleted_at = now()
  where id = p_notification_id
    and recipient_id = v_actor
    and deleted_at is null;

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.delete_my_member_notification(uuid) from public, anon;
grant execute on function public.delete_my_member_notification(uuid) to authenticated;
