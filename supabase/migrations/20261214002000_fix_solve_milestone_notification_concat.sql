create or replace function public.notify_solve_milestone()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  n integer;
  secs numeric;
  band text;
begin
  select count(*) into n
  from public.solves
  where profile_id = new.profile_id and puzzle_type = '3x3';

  if n in (1,5,10,25,50,100,250,500,1000) then
    perform public.notify_member(
      new.profile_id, null, 'solve_milestone',
      'Cột mốc thành tích mới',
      'Bạn đã lưu ' || n::text || ' lượt giải 3×3.',
      'achievement', new.id::text
    );
  end if;

  if new.puzzle_type = '3x3' and new.penalty::text <> 'dnf' and new.time_ms is not null then
    secs := new.time_ms / 1000.0;
    band := case
      when secs < 10 then 'Sub 10'
      when secs < 15 then 'Sub 15'
      when secs < 20 then 'Sub 20'
      when secs < 25 then 'Sub 25'
      when secs < 30 then 'Sub 30'
      else null
    end;

    if band is not null then
      perform public.notify_member(
        new.profile_id, null, 'sub_milestone',
        'Đạt cột mốc ' || band,
        'Bạn vừa có lượt giải ' || round(secs,2)::text || ' giây.',
        'achievement', new.id::text
      );
    end if;
  end if;
  return new;
end;
$$;
