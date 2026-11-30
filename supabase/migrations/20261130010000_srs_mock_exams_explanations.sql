-- Exam-prep features:
--   * questions.explanation    – optional worked solution / rationale (fill in via the dashboard)
--   * question_reviews         – spaced-repetition (SM-2) schedule per user & question
--   * study_history.mode       – 'review' | 'weakness' | 'due' | 'mock' (mock exams are tracked)
--   * record_quiz_session      – now also updates the spaced-repetition schedule and counts
--                                the day in Philippine time (Asia/Manila) instead of UTC
--   * record_flashcard_review  – flashcards update the schedule too
--   * get_due_questions        – questions due for review, most overdue first
--   * get_srs_summary          – per-subject totals: bank size, seen, due now

-- ------------------------------------------------------------------ explanations
alter table public.questions add column if not exists explanation text;

-- ------------------------------------------------------------------ history mode
alter table public.study_history add column if not exists mode text not null default 'review';
alter table public.study_history
  add constraint study_history_mode_check check (mode in ('review', 'weakness', 'due', 'mock'));

-- ------------------------------------------------------------------ spaced repetition
create table if not exists public.question_reviews (
  user_id          uuid    not null references auth.users(id) on delete cascade,
  question_id      integer not null references public.questions(id) on delete cascade,
  ease             real    not null default 2.5,
  interval_days    integer not null default 0,
  reps             integer not null default 0,
  lapses           integer not null default 0,
  due_at           timestamptz not null default now(),
  last_reviewed_at timestamptz,
  primary key (user_id, question_id)
);
create index if not exists question_reviews_due_idx on public.question_reviews (user_id, due_at);
create index if not exists question_reviews_question_idx on public.question_reviews (question_id);

alter table public.question_reviews enable row level security;
revoke all on public.question_reviews from anon;
revoke truncate, trigger, references on public.question_reviews from authenticated;
create policy "own reviews - select" on public.question_reviews for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own reviews - insert" on public.question_reviews for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own reviews - update" on public.question_reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- SM-2 step. quality: 0-5 (>=3 means remembered). Intervals are kept short at first
-- (1 day, then 3 days) because the board exam is only weeks away.
create or replace function public.srs_apply(p_question_id integer, p_quality integer)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  r public.question_reviews;
  q integer := least(5, greatest(0, p_quality));
begin
  if v_uid is null or p_question_id is null then return; end if;
  if not exists (select 1 from questions where id = p_question_id) then return; end if;

  insert into question_reviews (user_id, question_id) values (v_uid, p_question_id)
  on conflict do nothing;
  select * into r from question_reviews where user_id = v_uid and question_id = p_question_id for update;

  if q >= 3 then
    r.interval_days := case when r.reps = 0 then 1
                            when r.reps = 1 then 3
                            else greatest(r.interval_days + 1, round(r.interval_days * r.ease)::int) end;
    r.reps := r.reps + 1;
  else
    if r.reps > 0 then r.lapses := r.lapses + 1; end if;
    r.reps := 0;
    r.interval_days := 1;
  end if;
  r.ease := greatest(1.3, r.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));

  update question_reviews
     set ease = r.ease, interval_days = r.interval_days, reps = r.reps, lapses = r.lapses,
         due_at = now() + make_interval(days => r.interval_days),
         last_reviewed_at = now()
   where user_id = v_uid and question_id = p_question_id;
end;
$$;
revoke execute on function public.srs_apply(integer, integer) from anon, public;
grant execute on function public.srs_apply(integer, integer) to authenticated;

-- Flashcards: "Got it" = 4, "Repeat later" = 2.
create or replace function public.record_flashcard_review(p_question_id integer, p_quality integer)
returns void
language sql
security invoker
set search_path = public
as $$ select public.srs_apply(p_question_id, p_quality); $$;
revoke execute on function public.record_flashcard_review(integer, integer) from anon, public;
grant execute on function public.record_flashcard_review(integer, integer) to authenticated;

create or replace function public.get_due_questions(p_subject text, p_limit integer default 30)
returns setof public.questions
language sql
stable
security invoker
set search_path = public
as $$
  select q.*
    from question_reviews r
    join questions q on q.id = r.question_id
   where r.user_id = auth.uid()
     and r.due_at <= now()
     and trim(q.subject) = trim(p_subject)
   order by r.due_at
   limit least(coalesce(p_limit, 30), 500);
$$;
revoke execute on function public.get_due_questions(text, integer) from anon, public;
grant execute on function public.get_due_questions(text, integer) to authenticated;

create or replace function public.get_srs_summary()
returns table (subject text, bank_total integer, seen integer, due_now integer, due_tomorrow integer)
language sql
stable
security invoker
set search_path = public
as $$
  select trim(q.subject) as subject,
         count(*)::int as bank_total,
         count(r.question_id)::int as seen,
         count(*) filter (where r.due_at <= now())::int as due_now,
         count(*) filter (where r.due_at > now() and r.due_at <= now() + interval '1 day')::int as due_tomorrow
    from questions q
    left join question_reviews r on r.question_id = q.id and r.user_id = auth.uid()
   where q.subject is not null
   group by trim(q.subject);
$$;
revoke execute on function public.get_srs_summary() from anon, public;
grant execute on function public.get_srs_summary() to authenticated;

-- ------------------------------------------------------------------ quiz save (v2)
-- Same as before, plus: p_mode, spaced-repetition updates, and Philippine-time days.
-- p_mode has a default, so quizzes queued by the previous app version still save.
drop function if exists public.record_quiz_session(uuid, integer, integer, integer, jsonb);

create or replace function public.record_quiz_session(
  p_session_id uuid,
  p_score      integer,
  p_total      integer,
  p_time_spent integer,
  p_details    jsonb,
  p_mode       text default 'review'
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_day   text := to_char((now() at time zone 'Asia/Manila')::date, 'YYYY-MM-DD');
  v_mode  text := coalesce(nullif(p_mode, ''), 'review');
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
     or p_total < 1 or p_score < 0 or p_score > p_total or coalesce(p_time_spent, 0) < 0
     or v_mode not in ('review', 'weakness', 'due', 'mock') then
    raise exception 'invalid quiz payload' using errcode = '22023';
  end if;

  insert into study_history (id, user_id, score, total, details, mode)
  values (p_session_id, v_uid, p_score, p_total, p_details, v_mode)
  on conflict (id) do nothing;

  if not found then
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

    if jsonb_typeof(d->'qid') = 'number' then
      perform srs_apply((d->>'qid')::int, case when ok = 1 then 4 else 1 end);
    end if;
  end loop;

  update user_stats set stats_data = v_stats where user_id = v_uid;
  return v_stats;
end;
$$;

revoke execute on function public.record_quiz_session(uuid, integer, integer, integer, jsonb, text) from anon, public;
grant execute on function public.record_quiz_session(uuid, integer, integer, integer, jsonb, text) to authenticated;

-- ------------------------------------------------------------------ seed schedules from history
-- Every question a user has answered gets a schedule based on their most recent answer:
-- last answer wrong -> due now; last answer right -> due 3 days after that answer, and
-- if that date has already passed, spread randomly over the next 14 days so nobody
-- starts with hundreds of reviews due on day one.
insert into public.question_reviews (user_id, question_id, ease, interval_days, reps, lapses, due_at, last_reviewed_at)
select user_id, qid, 2.5,
       case when last_ok then 3 else 1 end,
       case when last_ok then 1 else 0 end,
       0,
       case when not last_ok then now()
            when last_at + interval '3 days' > now() then last_at + interval '3 days'
            else now() + random() * interval '14 days' end,
       last_at
  from (
    select distinct on (h.user_id, (d->>'qid')::int)
           h.user_id, (d->>'qid')::int as qid, coalesce((d->>'isCorrect')::boolean, false) as last_ok, h.created_at as last_at
      from public.study_history h
      cross join lateral jsonb_array_elements(case when jsonb_typeof(h.details) = 'array' then h.details else '[]'::jsonb end) d
     where jsonb_typeof(d->'qid') = 'number'
     order by h.user_id, (d->>'qid')::int, h.created_at desc
  ) last_answers
 where exists (select 1 from public.questions q where q.id = last_answers.qid)
on conflict (user_id, question_id) do nothing;
