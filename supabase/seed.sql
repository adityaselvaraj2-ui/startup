-- =========================================================
-- Campus Compass — Seed data
-- Run this once in the Supabase Dashboard → SQL Editor.
-- Idempotent: safe to re-run (every block checks if the table is
-- already populated before inserting).
-- =========================================================

-- ---------------------------------------------------------
-- 1. EVENTS (future-dated, one per category per college)
--    NOTE: VALUES columns are inferred as text/integer, so the
--    date column is cast explicitly (::date) — without it Postgres
--    raises 42804 "column 'date' is of type date but expression is
--    of type text".
-- ---------------------------------------------------------
insert into public.events (title, date, time, venue, college, category, capacity, registered)
select title, date::date, time, venue, college, category, capacity::integer, registered::integer
from (values
  ('HackFest 2026', '2026-08-22', '09:00', 'Hackathon Centre', 'SJCE', 'Technical', 300, 0),
  ('TALENTIA — Annual Cultural Fest', '2026-09-12', '10:00', 'SJCE Auditorium', 'SJCE', 'Cultural', 800, 0),
  ('Placement Drive — TCS', '2026-08-18', '09:30', 'Placement Block', 'SJCE', 'Placement', 150, 0),
  ('Tech Symposium 2026', '2026-08-28', '09:00', 'Auditorium & Exam Hall', 'SJIT', 'Technical', 400, 0),
  ('Sports Meet 2026', '2026-09-05', '07:00', 'Sports Ground', 'SJIT', 'Sports', 500, 0),
  ('CIT National Technical Symposium', '2026-09-19', '09:00', 'CIT Auditorium', 'CIT', 'Technical', 500, 0),
  ('Kalai Vizha — Culturals', '2026-10-02', '17:00', 'CIT Stadium (OAT)', 'CIT', 'Cultural', 1200, 0),
  ('AI & DS Hands-on Workshop', '2026-08-25', '10:00', 'AI & DS Block', 'KPR', 'Technical', 120, 0),
  ('KPR Sports Fiesta', '2026-09-26', '08:00', 'Track & Football Ground', 'KPR', 'Sports', 600, 0)
) as e(title, date, time, venue, college, category, capacity, registered)
where not exists (select 1 from public.events);

-- ---------------------------------------------------------
-- 2. TIMETABLE SLOTS (building_id must match ids in src/data/campusData.ts)
-- ---------------------------------------------------------
insert into public.timetable_slots (college, building_id, day_of_week, start_time, end_time, expected_headcount, class_name)
select college, building_id, day_of_week::smallint, start_time::time, end_time::time, expected_headcount::integer, class_name
from (values
  ('SJCE', 'sjce-cse-block', 1, '09:00', '10:00', 60, 'CSE 3rd Year — Data Structures'),
  ('SJCE', 'sjce-cse-block', 2, '10:00', '11:00', 55, 'CSE 3rd Year — Operating Systems'),
  ('SJCE', 'sjce-cse-block', 3, '09:00', '12:00', 60, 'CSE Lab — Batch A'),
  ('SJCE', 'sjce-cse-block', 4, '14:00', '16:00', 40, 'AI/ML Elective'),
  ('SJCE', 'sjce-library', 1, '08:00', '20:00', 120, 'General Study Hours'),
  ('SJCE', 'sjce-library', 2, '08:00', '20:00', 120, 'General Study Hours'),
  ('SJCE', 'sjce-library', 3, '08:00', '20:00', 120, 'General Study Hours'),
  ('SJCE', 'sjce-library', 4, '08:00', '20:00', 120, 'General Study Hours'),
  ('SJCE', 'sjce-library', 5, '08:00', '20:00', 120, 'General Study Hours'),
  ('SJCE', 'sjce-mba-block', 1, '09:30', '11:30', 45, 'MBA — Financial Management'),
  ('SJCE', 'sjce-mba-block', 3, '09:30', '11:30', 45, 'MBA — Marketing'),
  ('SJIT', 'sjit-class-block-1', 1, '09:00', '10:00', 70, 'ECE 2nd Year — Circuits'),
  ('SJIT', 'sjit-class-block-1', 2, '11:00', '12:00', 65, 'Mech 2nd Year — Thermodynamics'),
  ('SJIT', 'sjit-class-block-1', 5, '09:00', '11:00', 70, 'EEE 3rd Year — Machines Lab'),
  ('CIT', 'cit-main-building', 1, '08:30', '10:30', 55, 'CSE 2nd Year — DSA'),
  ('CIT', 'cit-main-building', 2, '08:30', '10:30', 50, 'Mech — CAD'),
  ('KPR', 'kpr-cse-block', 1, '09:00', '11:00', 60, 'CSE — Machine Learning'),
  ('KPR', 'kpr-cse-block', 2, '09:00', '10:00', 55, 'CSE — Cloud Computing'),
  ('KPR', 'kpr-library', 1, '08:00', '20:00', 150, 'Library Study'),
  ('KPR', 'kpr-library', 2, '08:00', '20:00', 150, 'Library Study'),
  ('KPR', 'kpr-library', 3, '08:00', '20:00', 150, 'Library Study'),
  ('KPR', 'kpr-library', 4, '08:00', '20:00', 150, 'Library Study'),
  ('KPR', 'kpr-library', 5, '08:00', '20:00', 150, 'Library Study')
) as t(college, building_id, day_of_week, start_time, end_time, expected_headcount, class_name)
where not exists (select 1 from public.timetable_slots);

-- ---------------------------------------------------------
-- 3. CROWD REPORTS (created 2 minutes ago so they land inside
--    the 30-minute "recent" window and show as LIVE in the UI)
-- ---------------------------------------------------------
insert into public.crowd_reports (college, building_id, level, created_at)
select college, building_id, level::smallint, created_at
from (values
  ('SJCE', 'sjce-cse-block', 2, now() - interval '2 minutes'),
  ('SJCE', 'sjce-library', 3, now() - interval '3 minutes'),
  ('SJCE', 'sjce-mba-block', 1, now() - interval '5 minutes'),
  ('SJIT', 'sjit-class-block-1', 2, now() - interval '4 minutes'),
  ('CIT', 'cit-main-building', 2, now() - interval '6 minutes'),
  ('KPR', 'kpr-cse-block', 1, now() - interval '7 minutes')
) as c(college, building_id, level, created_at)
where not exists (select 1 from public.crowd_reports);

-- ---------------------------------------------------------
-- 4. FEEDBACK (so the satisfaction gauge + rankings show data)
-- ---------------------------------------------------------
insert into public.feedback (college, department, year, anonymous, building, mood, comment)
select college, department, year, anonymous, building, mood::integer, comment
from (values
  ('SJCE', 'CSE', '3rd Year', false, 'CSE Block (Block 1)', 4, 'Labs are great, Wi-Fi could be faster.'),
  ('SJCE', 'MBA', '1st Year', false, 'MBA Block', 5, 'Very helpful faculty and clean campus.'),
  ('SJCE', NULL, NULL, true, 'Library', 3, 'Good books, crowded in the evening.'),
  ('SJIT', 'ECE', '2nd Year', false, 'Class Block 1 (2–4 Year)', 4, 'Good teaching, canteen can improve.'),
  ('CIT', 'MECH', '4th Year', false, 'CIT Main Building', 5, 'Best placements support on campus.'),
  ('KPR', 'CSE', '2nd Year', false, 'CSE Block', 4, 'New labs are excellent.')
) as f(college, department, year, anonymous, building, mood, comment)
where not exists (select 1 from public.feedback);

-- ---------------------------------------------------------
-- 5. ADMIN USER (optional — uncomment and fill in)
-- ---------------------------------------------------------
-- 1) Create the account first: Dashboard → Authentication → Users → Add user
-- 2) Replace <THE-USERS-UUID> with that user's id, then run:
--
-- insert into public.user_roles (user_id, role)
-- select '<THE-USERS-UUID>'::uuid, 'admin'
-- where not exists (
--   select 1 from public.user_roles
--   where user_id = '<THE-USERS-UUID>'::uuid and role = 'admin'
-- );
