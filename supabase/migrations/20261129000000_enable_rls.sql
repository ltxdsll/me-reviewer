-- Security hardening: enable Row Level Security on every public table.
-- Before this migration, anyone holding the public anon key (which ships in the
-- website's JavaScript) could read, edit, or delete every table without logging in.
--
-- After this migration:
--   * Logged-out visitors (anon) can access nothing.
--   * Logged-in users can read the question bank, but cannot change it.
--   * Logged-in users can only see/change their own stats, history and saved items.
--   * Logged-in users can submit reports, but cannot read or delete other reports.
--   * You (the owner) still have full access through the Supabase dashboard,
--     which uses the service role and bypasses RLS.

begin;

-- 1. Remove all table access from logged-out visitors.
revoke all on all tables in schema public from anon;
revoke execute on function public.get_random_questions(text, text[], text[], integer) from anon, public;
grant execute on function public.get_random_questions(text, text[], text[], integer) to authenticated;

-- Logged-in users never need TRUNCATE / TRIGGER / REFERENCES.
revoke truncate, trigger, references on all tables in schema public from authenticated;

-- 2. Question bank: read-only for logged-in users.
alter table public.questions enable row level security;
revoke insert, update, delete on public.questions from authenticated;
create policy "questions readable by logged-in users"
  on public.questions for select to authenticated using (true);

-- 3. Per-user tables: each user only touches their own rows.
alter table public.user_stats enable row level security;
create policy "own stats - select" on public.user_stats for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own stats - insert" on public.user_stats for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own stats - update" on public.user_stats for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.study_history enable row level security;
create policy "own history - select" on public.study_history for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own history - insert" on public.study_history for insert to authenticated
  with check (user_id = (select auth.uid()));

alter table public.saved_items enable row level security;
create policy "own saved - select" on public.saved_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own saved - insert" on public.saved_items for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own saved - delete" on public.saved_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- quiz_results already had RLS on but no policies (unused by the app); keep it locked
-- and add owner-only access in case it gets used later.
create policy "own quiz results - select" on public.quiz_results for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own quiz results - insert" on public.quiz_results for insert to authenticated
  with check (user_id = (select auth.uid()));

-- 4. Reports: users can submit, only the owner (dashboard) can read them.
alter table public.reported_questions enable row level security;
revoke select, update, delete on public.reported_questions from authenticated;
create policy "submit own report" on public.reported_questions for insert to authenticated
  with check (user_id = (select auth.uid()));

-- 5. Make ownership mandatory going forward (all existing rows already have a user_id).
alter table public.study_history      alter column user_id set not null;
alter table public.saved_items        alter column user_id set not null;
alter table public.reported_questions alter column user_id set not null;

-- 6. The filters view should run with the caller's permissions, not the creator's.
alter view public.unique_filters set (security_invoker = true);
revoke all on public.unique_filters from authenticated;
grant select on public.unique_filters to authenticated;

-- 7. Pin the function's search_path (advisor warning).
alter function public.get_random_questions(text, text[], text[], integer) set search_path = public;

-- 8. Indexes on user_id so per-user lookups stay fast as history grows.
create index if not exists study_history_user_created_idx on public.study_history (user_id, created_at desc);
create index if not exists saved_items_user_created_idx   on public.saved_items (user_id, created_at desc);
create index if not exists reported_questions_user_idx    on public.reported_questions (user_id);
create index if not exists quiz_results_user_idx          on public.quiz_results (user_id);

commit;
