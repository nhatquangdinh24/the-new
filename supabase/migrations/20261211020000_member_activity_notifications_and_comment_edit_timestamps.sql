alter table public.announcement_comments add column if not exists edited_at timestamptz;
create or replace function public.set_announcement_comment_edited_at()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.body is distinct from old.body then new.edited_at := now(); end if;
 return new;
end; $$;
drop trigger if exists announcement_comment_edited_at on public.announcement_comments;
create trigger announcement_comment_edited_at before update on public.announcement_comments
for each row execute function public.set_announcement_comment_edited_at();

drop policy if exists "owner or head speedcuber deletes solves" on public.solves;
create policy "members delete own solves" on public.solves for delete to authenticated
using (profile_id = (select auth.uid()));

create table if not exists public.member_notifications (
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null, kind text not null, title text not null,
 body text not null default '', target_type text, target_id text, created_at timestamptz not null default now(),
 read_at timestamptz, deleted_at timestamptz
);
create index if not exists member_notifications_recipient_created_idx on public.member_notifications(recipient_id,created_at desc);
alter table public.member_notifications enable row level security;
revoke all on public.member_notifications from anon;
grant select,update on public.member_notifications to authenticated;
drop policy if exists "members read own notifications" on public.member_notifications;
create policy "members read own notifications" on public.member_notifications for select to authenticated using(recipient_id=(select auth.uid()) and deleted_at is null);
drop policy if exists "members update own notifications" on public.member_notifications;
create policy "members update own notifications" on public.member_notifications for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));

create or replace function public.notify_member(p_recipient uuid,p_actor uuid,p_kind text,p_title text,p_body text default '',p_target_type text default null,p_target_id text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_recipient is null or p_recipient=p_actor then return; end if;
 insert into public.member_notifications(recipient_id,actor_id,kind,title,body,target_type,target_id)
 values(p_recipient,p_actor,p_kind,p_title,coalesce(p_body,''),p_target_type,p_target_id);
end; $$;
revoke all on function public.notify_member(uuid,uuid,text,text,text,text,text) from public,anon,authenticated;

create or replace function public.notify_profile_status_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status and new.status::text='approved' then
  perform public.notify_member(new.id,null,'approved','Tài khoản đã được phê duyệt','Bạn đã được duyệt trở thành thành viên CLB.','account',new.id::text);
 end if; return new;
end; $$;
drop trigger if exists notify_profile_approval on public.profiles;
create trigger notify_profile_approval after update of status on public.profiles for each row execute function public.notify_profile_status_change();

create or replace function public.notify_role_assignment() returns trigger language plpgsql security definer set search_path='' as $$
declare role_label text;
begin
 select label into role_label from public.roles where id=new.role_id;
 perform public.notify_member(new.profile_id,new.assigned_by,'role_assigned','Bạn vừa được cấp thẻ chức năng',coalesce(role_label,new.role_id),'account',new.role_id);
 return new;
end; $$;
drop trigger if exists notify_profile_role_assignment on public.profile_roles;
create trigger notify_profile_role_assignment after insert on public.profile_roles for each row execute function public.notify_role_assignment();

create or replace function public.notify_new_announcement() returns trigger language plpgsql security definer set search_path='' as $$
declare p record;
begin
 for p in select id from public.profiles where status::text='approved' and id<>coalesce(new.author_id,'00000000-0000-0000-0000-000000000000') loop
  if new.audience='public' or exists(select 1 from public.profile_roles pr where pr.profile_id=p.id) then
   perform public.notify_member(p.id,new.author_id,'announcement','Có thông báo mới',new.title,'announcement',new.id::text);
  end if;
 end loop; return new;
end; $$;
drop trigger if exists notify_announcement_insert on public.announcements;
create trigger notify_announcement_insert after insert on public.announcements for each row execute function public.notify_new_announcement();

create or replace function public.notify_announcement_reply() returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 select author_id into owner_id from public.announcements where id=new.announcement_id;
 if new.parent_comment_id is not null then select author_id into owner_id from public.announcement_comments where id=new.parent_comment_id; end if;
 perform public.notify_member(owner_id,new.author_id,'announcement_reply','Có người trả lời thảo luận',left(new.body,180),'announcement',new.announcement_id::text);
 return new;
end; $$;
drop trigger if exists notify_announcement_comment_reply on public.announcement_comments;
create trigger notify_announcement_comment_reply after insert on public.announcement_comments for each row execute function public.notify_announcement_reply();

create or replace function public.notify_solve_milestone() returns trigger language plpgsql security definer set search_path='' as $$
declare n integer; secs numeric; band text;
begin
 select count(*) into n from public.solves where profile_id=new.profile_id and puzzle_type='3x3';
 if n in (1,5,10,25,50,100,250,500,1000) then
  perform public.notify_member(new.profile_id,null,'solve_milestone','Cột mốc thành tích mới','Bạn đã lưu '||n::text||' lượt giải 3×3.','achievement',new.id::text);
 end if;
 if new.puzzle_type='3x3' and new.penalty::text<>'dnf' and new.time_ms is not null then
  secs:=new.time_ms/1000.0;
  band:=case when secs<10 then 'Sub 10' when secs<15 then 'Sub 15' when secs<20 then 'Sub 20' when secs<25 then 'Sub 25' when secs<30 then 'Sub 30' else null end;
  if band is not null then perform public.notify_member(new.profile_id,null,'sub_milestone','Đạt cột mốc '||band,'Bạn vừa có lượt giải '||round(secs,2)::text||' giây.','achievement',new.id::text); end if;
 end if; return new;
end; $$;
drop trigger if exists notify_solve_milestone_insert on public.solves;
create trigger notify_solve_milestone_insert after insert on public.solves for each row execute function public.notify_solve_milestone();
