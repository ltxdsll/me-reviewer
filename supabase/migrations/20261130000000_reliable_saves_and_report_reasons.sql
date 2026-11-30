-- 1. Saving a finished quiz becomes one atomic server call (record_quiz_session):
--    * history + stats are saved together, or not at all;
--    * stats are updated on the server under a row lock, so two devices/tabs can no
--      longer overwrite each other's progress;
--    * the client sends its own session id, so retrying after a network error never
--      double-counts a quiz.
-- 2. Saved items, reports and history entries now point at questions by id instead
--    of by question wording (existing rows are backfilled).
-- 3. Reports get a reason and an optional note, plus a dashboard-only overview view.

-- ---------------------------------------------------------------- question ids
alter table public.saved_items
  add column if not exists question_id integer references public.questions(id) on delete set null;
alter table public.reported_questions
  add column if not exists question_id integer references public.questions(id) on delete set null;

-- Backfill by matching wording (lowest id wins when a wording appears twice).
update public.saved_items s
   set question_id = (select min(q.id) from public.questions q where q.question_text = s.question_text)
 where s.question_id is null;
update public.reported_questions r
   set question_id = (select min(q.id) from public.questions q where q.question_text = r.question_text)
 where r.question_id is null;

-- Add "qid" to every entry inside existing study_history.details.
update public.study_history h
   set details = (
     select jsonb_agg(
              case when d ? 'qid' then d
                   else d || coalesce(
                     (select jsonb_build_object('qid', min(q.id)) from public.questions q
                       where q.question_text = d->>'q' having min(q.id) is not null),
                     '{}'::jsonb)
              end order by ord)
       from jsonb_array_elements(h.details) with ordinality as e(d, ord))
 where jsonb_typeof(h.details) = 'array' and jsonb_array_length(h.details) > 0;

create index if not exists saved_items_question_idx        on public.saved_items (question_id);
create index if not exists reported_questions_question_idx on public.reported_questions (question_id);

-- ---------------------------------------------------------------- report reasons
alter table public.reported_questions
  add column if not exists reason text,
  add column if not exists note text,
  add column if not exists resolved boolean not null default false;

alter table public.reported_questions
  add constraint reported_questions_reason_check
    check (reason is null or reason in ('typo', 'wrong_answer', 'bad_choices', 'missing_info', 'duplicate', 'other')),
  add constraint reported_questions_note_length check (note is null or char_length(note) <= 500);

-- Users may set reason/note when reporting, but not "resolved" (only you, in the dashboard).
revoke insert on public.reported_questions from authenticated;
grant insert (user_id, question_id, question_text, reason, note) on public.reported_questions to authenticated;

-- Dashboard-only overview: one row per reported question, newest first.
-- Open it in Supabase → Table Editor → reports_overview (not reachable from the app).
create or replace view public.reports_overview
with (security_invoker = true) as
select q.id                                   as question_id,
       q.subject,
       q.set_name,
       coalesce(q.question_text, max(r.question_text)) as question_text,
       q.option_a, q.option_b, q.option_c, q.option_d,
       q.correct_answer,
       count(*)                               as times_reported,
       array_agg(distinct coalesce(r.reason, 'unspecified')) as reasons,
       array_remove(array_agg(r.note order by r.created_at desc), null) as notes,
       max(r.created_at)                      as last_reported
  from public.reported_questions r
  left join public.questions q on q.id = r.question_id
 where not r.resolved
 group by q.id, r.question_id, case when r.question_id is null then r.question_text end
 order by max(r.created_at) desc;

revoke all on public.reports_overview from anon, authenticated, public;

-- ---------------------------------------------------------------- atomic quiz save
create or replace function public.record_quiz_session(
  p_session_id uuid,
  p_score      integer,
  p_total      integer,
  p_time_spent integer,
  p_details    jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_day   text := to_char((now() at time zone 'utc')::date, 'YYYY-MM-DD');
  v_stats jsonb;
  d       jsonb;
  s       jsonb;
  t       jsonb;
  v_subj  text;
  v_type  text;
  v_topic text;
  ok      integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_session_id is null or jsonb_typeof(p_details) is distinct from 'array'
     or jsonb_array_length(p_details) <> p_total
     or p_total < 1 or p_score < 0 or p_score > p_total or coalesce(p_time_spent, 0) < 0 then
    raise exception 'invalid quiz payload' using errcode = '22023';
  end if;

  insert into study_history (id, user_id, score, total, details)
  values (p_session_id, v_uid, p_score, p_total, p_details)
  on conflict (id) do nothing;

  if not found then
    -- Already recorded by an earlier attempt: just return the current stats.
    select stats_data into v_stats from user_stats where user_id = v_uid;
    return v_stats;
  end if;

  insert into user_stats (user_id, stats_data) values (v_uid, '{}'::jsonb)
  on conflict (user_id) do nothing;
  select stats_data into v_stats from user_stats where user_id = v_uid for update;

  v_stats := v_stats || jsonb_build_object(
    'totalQuizzes',   coalesce((v_stats->>'totalQuizzes')::numeric, 0) + 1,
    'totalQuestions', coalesce((v_stats->>'totalQuestions')::numeric, 0) + p_total,
    'correctAnswers', coalesce((v_stats->>'correctAnswers')::numeric, 0) + p_score,
    'totalTimeSpent', coalesce((v_stats->>'totalTimeSpent')::numeric, 0) + coalesce(p_time_spent, 0),
    'history',  coalesce(v_stats->'history', '{}'::jsonb)
                || jsonb_build_object(v_day, coalesce((v_stats->'history'->>v_day)::numeric, 0) + p_total),
    'subjects', coalesce(v_stats->'subjects', '{}'::jsonb)
  );

  for d in select value from jsonb_array_elements(p_details) loop
    v_subj  := coalesce(nullif(d->>'subject', ''), 'Mixed');
    v_type  := coalesce(nullif(d->>'type', ''), 'Uncategorized');
    v_topic := coalesce(nullif(d->>'topic', ''), 'General');
    ok      := case when (d->>'isCorrect')::boolean then 1 else 0 end;

    s := coalesce(v_stats->'subjects'->v_subj, '{}'::jsonb);
    s := s || jsonb_build_object(
      'correct', coalesce((s->>'correct')::numeric, 0) + ok,
      'total',   coalesce((s->>'total')::numeric, 0) + 1);

    t := coalesce(s->'types'->v_type, '{}'::jsonb);
    s := s || jsonb_build_object('types', coalesce(s->'types', '{}'::jsonb) || jsonb_build_object(v_type,
           jsonb_build_object('correct', coalesce((t->>'correct')::numeric, 0) + ok,
                              'total',   coalesce((t->>'total')::numeric, 0) + 1)));

    t := coalesce(s->'topics'->v_topic, '{}'::jsonb);
    s := s || jsonb_build_object('topics', coalesce(s->'topics', '{}'::jsonb) || jsonb_build_object(v_topic,
           jsonb_build_object('correct', coalesce((t->>'correct')::numeric, 0) + ok,
                              'total',   coalesce((t->>'total')::numeric, 0) + 1)));

    v_stats := jsonb_set(v_stats, array['subjects', v_subj], s);
  end loop;

  update user_stats set stats_data = v_stats where user_id = v_uid;
  return v_stats;
end;
$$;

revoke execute on function public.record_quiz_session(uuid, integer, integer, integer, jsonb) from anon, public;
grant execute on function public.record_quiz_session(uuid, integer, integer, integer, jsonb) to authenticated;
