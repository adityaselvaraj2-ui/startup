#!/usr/bin/env node
/**
 * Seeds the Campus Compass Supabase database with demo data (idempotent).
 *
 * Mirrors supabase/seed.sql via the REST API using the service role key,
 * which bypasses RLS. Each table is seeded only when empty, so re-running
 * is safe.
 *
 * Usage:
 *   SUPABASE_SERVICE_ROLE_KEY=sb_secret_... node scripts/seed-supabase.mjs
 *
 * Optionally provision an admin account for the Admin tab:
 *   SUPABASE_SERVICE_ROLE_KEY=sb_secret_... \
 *     ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='your-password' \
 *     node scripts/seed-supabase.mjs
 *
 * The service role key is read from the environment only — never commit it.
 */

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://nusfluukjrrcexykthqc.supabase.co').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('Set SUPABASE_SERVICE_ROLE_KEY (Supabase Dashboard → Project Settings → API → service_role / sb_secret_…).');
  process.exit(1);
}

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 400)}`);
  }
  return res;
}

async function isEmpty(table) {
  const res = await rest(`${table}?select=id&limit=1`);
  const rows = await res.json();
  return rows.length === 0;
}

async function seed(table, rows) {
  if (!(await isEmpty(table))) {
    console.log(`• ${table}: already has data — skipping`);
    return;
  }
  await rest(table, { method: 'POST', body: rows });
  console.log(`• ${table}: seeded ${rows.length} row(s)`);
}

const minutesAgo = (n) => new Date(Date.now() - n * 60_000).toISOString();

// ---------------------------------------------------------------- 1. EVENTS
await seed('events', [
  ['HackFest 2026', '2026-08-22', '09:00', 'Hackathon Centre', 'SJCE', 'Technical', 300, 0],
  ['TALENTIA — Annual Cultural Fest', '2026-09-12', '10:00', 'SJCE Auditorium', 'SJCE', 'Cultural', 800, 0],
  ['Placement Drive — TCS', '2026-08-18', '09:30', 'Placement Block', 'SJCE', 'Placement', 150, 0],
  ['Tech Symposium 2026', '2026-08-28', '09:00', 'Auditorium & Exam Hall', 'SJIT', 'Technical', 400, 0],
  ['Sports Meet 2026', '2026-09-05', '07:00', 'Sports Ground', 'SJIT', 'Sports', 500, 0],
  ['CIT National Technical Symposium', '2026-09-19', '09:00', 'CIT Auditorium', 'CIT', 'Technical', 500, 0],
  ['Kalai Vizha — Culturals', '2026-10-02', '17:00', 'CIT Stadium (OAT)', 'CIT', 'Cultural', 1200, 0],
  ['AI & DS Hands-on Workshop', '2026-08-25', '10:00', 'AI & DS Block', 'KPR', 'Technical', 120, 0],
  ['KPR Sports Fiesta', '2026-09-26', '08:00', 'Track & Football Ground', 'KPR', 'Sports', 600, 0],
].map(([title, date, time, venue, college, category, capacity, registered]) => ({
  title, date, time, venue, college, category, capacity, registered,
})));

// ------------------------------------------------------ 2. TIMETABLE SLOTS
await seed('timetable_slots', [
  ['SJCE', 'sjce-cse-block', 1, '09:00', '10:00', 60, 'CSE 3rd Year — Data Structures'],
  ['SJCE', 'sjce-cse-block', 2, '10:00', '11:00', 55, 'CSE 3rd Year — Operating Systems'],
  ['SJCE', 'sjce-cse-block', 3, '09:00', '12:00', 60, 'CSE Lab — Batch A'],
  ['SJCE', 'sjce-cse-block', 4, '14:00', '16:00', 40, 'AI/ML Elective'],
  ['SJCE', 'sjce-library', 1, '08:00', '20:00', 120, 'General Study Hours'],
  ['SJCE', 'sjce-library', 2, '08:00', '20:00', 120, 'General Study Hours'],
  ['SJCE', 'sjce-library', 3, '08:00', '20:00', 120, 'General Study Hours'],
  ['SJCE', 'sjce-library', 4, '08:00', '20:00', 120, 'General Study Hours'],
  ['SJCE', 'sjce-library', 5, '08:00', '20:00', 120, 'General Study Hours'],
  ['SJCE', 'sjce-mba-block', 1, '09:30', '11:30', 45, 'MBA — Financial Management'],
  ['SJCE', 'sjce-mba-block', 3, '09:30', '11:30', 45, 'MBA — Marketing'],
  ['SJIT', 'sjit-class-block-1', 1, '09:00', '10:00', 70, 'ECE 2nd Year — Circuits'],
  ['SJIT', 'sjit-class-block-1', 2, '11:00', '12:00', 65, 'Mech 2nd Year — Thermodynamics'],
  ['SJIT', 'sjit-class-block-1', 5, '09:00', '11:00', 70, 'EEE 3rd Year — Machines Lab'],
  ['CIT', 'cit-main-building', 1, '08:30', '10:30', 55, 'CSE 2nd Year — DSA'],
  ['CIT', 'cit-main-building', 2, '08:30', '10:30', 50, 'Mech — CAD'],
  ['KPR', 'kpr-cse-block', 1, '09:00', '11:00', 60, 'CSE — Machine Learning'],
  ['KPR', 'kpr-cse-block', 2, '09:00', '10:00', 55, 'CSE — Cloud Computing'],
  ['KPR', 'kpr-library', 1, '08:00', '20:00', 150, 'Library Study'],
  ['KPR', 'kpr-library', 2, '08:00', '20:00', 150, 'Library Study'],
  ['KPR', 'kpr-library', 3, '08:00', '20:00', 150, 'Library Study'],
  ['KPR', 'kpr-library', 4, '08:00', '20:00', 150, 'Library Study'],
  ['KPR', 'kpr-library', 5, '08:00', '20:00', 150, 'Library Study'],
].map(([college, building_id, day_of_week, start_time, end_time, expected_headcount, class_name]) => ({
  college, building_id, day_of_week, start_time, end_time, expected_headcount, class_name,
})));

// --------------------------------------------------------- 3. CROWD REPORTS
// Timestamps land inside the 30-minute "recent" window → show as LIVE.
await seed('crowd_reports', [
  ['SJCE', 'sjce-cse-block', 2, minutesAgo(2)],
  ['SJCE', 'sjce-library', 3, minutesAgo(3)],
  ['SJCE', 'sjce-mba-block', 1, minutesAgo(5)],
  ['SJIT', 'sjit-class-block-1', 2, minutesAgo(4)],
  ['CIT', 'cit-main-building', 2, minutesAgo(6)],
  ['KPR', 'kpr-cse-block', 1, minutesAgo(7)],
].map(([college, building_id, level, created_at]) => ({ college, building_id, level, created_at })));

// ------------------------------------------------------------- 4. FEEDBACK
await seed('feedback', [
  ['SJCE', 'CSE', '3rd Year', false, 'CSE Block (Block 1)', 4, 'Labs are great, Wi-Fi could be faster.'],
  ['SJCE', 'MBA', '1st Year', false, 'MBA Block', 5, 'Very helpful faculty and clean campus.'],
  ['SJCE', null, null, true, 'Library', 3, 'Good books, crowded in the evening.'],
  ['SJIT', 'ECE', '2nd Year', false, 'Class Block 1 (2–4 Year)', 4, 'Good teaching, canteen can improve.'],
  ['CIT', 'MECH', '4th Year', false, 'CIT Main Building', 5, 'Best placements support on campus.'],
  ['KPR', 'CSE', '2nd Year', false, 'CSE Block', 4, 'New labs are excellent.'],
].map(([college, department, year, anonymous, building, mood, comment]) => ({
  college, department, year, anonymous, building, mood, comment,
})));

// --------------------------------------------------- 5. ADMIN USER (optional)
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const email = process.env.ADMIN_EMAIL;
  let userId;

  const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password: process.env.ADMIN_PASSWORD, email_confirm: true }),
  });

  if (createRes.ok) {
    const created = await createRes.json();
    userId = created.id;
    console.log(`• admin: created auth user ${email}`);
  } else if (createRes.status === 422 || createRes.status === 400) {
    const listRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, {
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
    });
    const { users = [] } = await listRes.json();
    const existing = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!existing) throw new Error(`Could not create admin: ${await createRes.text()}`);
    userId = existing.id;
    console.log(`• admin: ${email} already exists — granting role`);
  } else {
    throw new Error(`Could not create admin user: ${await createRes.text()}`);
  }

  await rest('user_roles', {
    method: 'POST',
    body: [{ user_id: userId, role: 'admin' }],
    prefer: 'resolution=ignore-duplicates',
  });
  console.log(`• admin: 'admin' role granted to ${email}`);
} else {
  console.log('• admin: skipped (set ADMIN_EMAIL + ADMIN_PASSWORD to provision an admin account)');
}

console.log('\nDone. Hard-refresh the app to see the seeded data.');
