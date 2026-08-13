-- =========================================================
-- Grant the feedback_public_stats view to anon + authenticated.
--
-- The view only exposes public aggregates (college, building, avg_mood,
-- response_count) — no comments, departments, or years. It was created
-- without security_invoker, so it runs with the owner's privileges and
-- is safe to read directly; previously only the SECURITY DEFINER
-- function (get_feedback_public_stats) was granted, which made the
-- client's direct view query fail with permission denied.
--
-- NOTE: this supersedes the (now stale) comment in the original
-- feedback migration claiming "the view can't be read directly" — it
-- CAN be read directly now that this grant exists. The client also
-- reads through the RPC, which continues to work.
-- =========================================================

grant select on public.feedback_public_stats to anon, authenticated;
