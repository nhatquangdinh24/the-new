create or replace function public.delete_solve(p_solve_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_owner uuid;
begin
 if v_actor is null then raise exception using errcode='42501',message='Bạn cần đăng nhập để xóa thành tích.'; end if;
 if not private.is_approved(v_actor) or not private.can_view_achievements(v_actor) then
  raise exception using errcode='42501',message='Tài khoản chưa có quyền quản lý thành tích.';
 end if;
 select s.profile_id into v_owner from public.solves s where s.id=p_solve_id;
 if not found then return false; end if;
 if v_owner is distinct from v_actor then raise exception using errcode='42501',message='Chỉ có thể xóa thành tích của chính bạn.'; end if;
 delete from public.solves where id=p_solve_id and profile_id=v_actor;
 return found;
end; $$;
revoke all on function public.delete_solve(uuid) from public,anon;
grant execute on function public.delete_solve(uuid) to authenticated;
drop policy if exists "owner or head speedcuber deletes solves" on public.solves;
create policy "members delete own solves" on public.solves for delete to authenticated
using(profile_id=(select auth.uid()));
