-- =========================================================
-- 1. ADMIN ROLES
-- =========================================================
create type public.app_role as enum ('admin');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

create policy "users can see their own roles"
  on public.user_roles for select
  to authenticated
  using (auth.uid() = user_id);

-- =========================================================
-- 2. EVENTS  (public read, admin write)
-- =========================================================
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  date date not null,
  time text not null,
  venue text not null,
  college text not null check (college in ('SJCE', 'SJIT', 'CIT', 'KPR')),
  category text not null,
  capacity integer not null default 200,
  registered integer not null default 0,
  added_by_admin boolean not null default true,
  created_at timestamptz not null default now()
);

grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;
grant all on public.events to service_role;

alter table public.events enable row level security;

create policy "anyone can view events"
  on public.events for select
  using (true);

create policy "admins can insert events"
  on public.events for insert
  to authenticated
  with check (public.has_role(auth.uid(), 'admin'));

create policy "admins can update events"
  on public.events for update
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "admins can delete events"
  on public.events for delete
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

alter publication supabase_realtime add table public.events;

-- =========================================================
-- 3. FEEDBACK  (edge-function-only inserts, admin-only reads)
-- =========================================================
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  college text not null check (college in ('SJCE', 'SJIT', 'CIT', 'KPR')),
  department text,
  year text,
  anonymous boolean not null default false,
  building text,
  mood integer not null check (mood between 0 and 5),
  comment text,
  created_at timestamptz not null default now()
);

-- No anon/authenticated insert grant — inserts go through edge function (service_role).
grant select on public.feedback to authenticated;
grant all on public.feedback to service_role;

alter table public.feedback enable row level security;

create policy "admins can view raw feedback"
  on public.feedback for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- Public aggregate view (no comments, no dept/year)
create view public.feedback_public_stats
with (security_invoker = true) as
select
  college,
  building,
  round(avg(mood)::numeric, 2) as avg_mood,
  count(*) as response_count
from public.feedback
group by college, building;

-- View can't be read directly (RLS on base table blocks it), so expose via SECURITY DEFINER function.
create or replace function public.get_feedback_public_stats()
returns table (college text, building text, avg_mood numeric, response_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    college,
    building,
    round(avg(mood)::numeric, 2) as avg_mood,
    count(*)::bigint as response_count
  from public.feedback
  group by college, building
$$;

grant execute on function public.get_feedback_public_stats() to anon, authenticated;

-- =========================================================
-- 4. RATE LIMITING  (private — service_role only)
-- =========================================================
create table public.rate_limit_events (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  action text not null,
  created_at timestamptz not null default now()
);

grant all on public.rate_limit_events to service_role;

alter table public.rate_limit_events enable row level security;
-- Intentionally no policies for anon/authenticated => default deny.

create index rate_limit_events_lookup
  on public.rate_limit_events (ip_hash, action, created_at);