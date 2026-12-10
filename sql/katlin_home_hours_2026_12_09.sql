-- 2026-12-09 (Katlin, from Vietnam): her hours are fixed on HER clock (Mon-Fri 5:30-8:00 AM, Asia/Ho_Chi_Minh, no
-- daylight time). Every booking function (open_slots, interview_book, interview_video_times, ...) reads
-- coordinator_availability in Central, so her Central rows are rebuilt from coordinator_home_hours every hour:
-- Sun-Thu 4:30-7:00 PM on standard time, 5:30-8:00 PM on daylight time. Nothing else changes.
-- Note: editing Katlin's interview hours on Today > Calendar is overwritten within the hour; change coordinator_home_hours.
-- Undo: delete from coordinator_home_hours; select cron.unschedule('sync-home-hours');
--       then restore Katlin's rows from coordinator_availability_backup_2026_12_09.

create table if not exists public.coordinator_availability_backup_2026_12_09 as
  select * from public.coordinator_availability;

create table if not exists public.coordinator_home_hours (
  id uuid primary key default gen_random_uuid(),
  coordinator_id uuid not null references public.coordinators(id) on delete cascade,
  activity text not null default 'interview',
  home_tz text not null,
  day_of_week int not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  video boolean not null default false,
  active boolean not null default true,
  note text
);
alter table public.coordinator_home_hours enable row level security;
drop policy if exists home_hours_read on public.coordinator_home_hours;
create policy home_hours_read on public.coordinator_home_hours for select to authenticated using (true);

create or replace function public.sync_home_hours()
returns int language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; r record; d date; s timestamptz; e timestamptz;
begin
  -- whoever has home hours for an activity: their Central rows for it come only from here
  delete from public.coordinator_availability av
   using (select distinct coordinator_id, activity from public.coordinator_home_hours where active) h
   where av.coordinator_id = h.coordinator_id and av.activity = h.activity;
  for r in select * from public.coordinator_home_hours where active loop
    d := (now() at time zone r.home_tz)::date;
    d := d + ((r.day_of_week - extract(dow from d)::int + 7) % 7);
    s := (d + r.start_time) at time zone r.home_tz;
    e := (d + r.end_time)   at time zone r.home_tz;
    if (s at time zone 'America/Chicago')::date <> (e at time zone 'America/Chicago')::date then
      raise warning 'home hours % cross midnight in Central, skipped', r.id; continue;
    end if;
    insert into public.coordinator_availability (coordinator_id, activity, day_of_week, start_time, end_time, active, video)
    values (r.coordinator_id, r.activity,
            extract(dow from (s at time zone 'America/Chicago'))::int,
            (s at time zone 'America/Chicago')::time, (e at time zone 'America/Chicago')::time, true, r.video);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.sync_home_hours() from public, anon, authenticated;

-- Katlin: Mon-Fri 5:30-8:00 AM Vietnam, video interviews
insert into public.coordinator_home_hours (coordinator_id, activity, home_tz, day_of_week, start_time, end_time, video, note)
select c.id, 'interview', 'Asia/Ho_Chi_Minh', dow, '05:30', '08:00', true, 'Katlin email 2026-12-09: Mon-Fri 5:30-8:00 AM Vietnam'
from public.coordinators c, generate_series(1,5) dow
where c.name = 'Katlin' and c.active
  and not exists (select 1 from public.coordinator_home_hours h where h.coordinator_id = c.id);

select public.sync_home_hours();

select cron.unschedule(jobid) from cron.job where jobname = 'sync-home-hours';
select cron.schedule('sync-home-hours', '5 * * * *', $c$select public.sync_home_hours()$c$);
