-- Timetable slots
create table public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  college text not null check (college in ('SJCE', 'SJIT', 'CIT', 'KPR')),
  building_id text not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  expected_headcount integer not null check (expected_headcount >= 0),
  class_name text,
  created_at timestamptz not null default now()
);

grant select on public.timetable_slots to anon, authenticated;
grant all on public.timetable_slots to service_role;

alter table public.timetable_slots enable row level security;

create policy "anyone can view timetable slots"
  on public.timetable_slots for select
  using (true);

create policy "admins can manage timetable slots"
  on public.timetable_slots for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create index timetable_slots_lookup on public.timetable_slots (college, building_id, day_of_week);

-- Crowd reports
create table public.crowd_reports (
  id uuid primary key default gen_random_uuid(),
  college text not null check (college in ('SJCE', 'SJIT', 'CIT', 'KPR')),
  building_id text not null,
  level smallint not null check (level between 0 and 3),
  created_at timestamptz not null default now()
);

grant select on public.crowd_reports to anon, authenticated;
grant all on public.crowd_reports to service_role;

alter table public.crowd_reports enable row level security;

create policy "anyone can view recent crowd reports"
  on public.crowd_reports for select
  using (created_at > now() - interval '30 minutes');

alter publication supabase_realtime add table public.crowd_reports;

-- Aggregate view
create view public.crowd_reports_recent as
select
  college,
  building_id,
  avg(level)::numeric as avg_level,
  count(*) as report_count,
  max(created_at) as last_reported
from public.crowd_reports
where created_at > now() - interval '30 minutes'
group by college, building_id;

grant select on public.crowd_reports_recent to anon, authenticated;