-- =========================================================
-- Fix feedback_public_stats so anon/authenticated can read it.
--
-- The original migration created the view with
-- (security_invoker = true), which runs the view with the
-- CALLER's privileges — and anon has no RLS path to the base
-- feedback table, so the view always returned empty rows even
-- after the grant in 20260725140000_public_feedback_stats_view_grant.sql.
--
-- The view only exposes public aggregates (college, building,
-- avg_mood, response_count) — no comments, departments, or years —
-- so running it with the owner's privileges is safe and matches
-- the intent of that grant migration.
-- =========================================================

alter view public.feedback_public_stats reset (security_invoker);
