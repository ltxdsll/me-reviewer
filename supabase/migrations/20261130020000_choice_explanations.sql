-- Per-choice explanations ("why B, C and D are wrong").
--
-- questions.explanation          – why the correct answer is right (already existed)
-- questions.choice_notes         – {"A": "...", "B": "...", "C": "...", "D": "..."} keyed by the
--                                  ORIGINAL letter, so shuffling choices in the app is safe.
--                                  The correct letter may be left out (explanation covers it).
-- questions.explanation_source   – 'author' (you wrote/checked it) or 'ai' (drafted by Claude,
--                                  shown with an "AI-drafted" label until you review it)
-- questions.answer_key_flag      – set when drafting found a likely answer-key problem; such
--                                  questions get NO explanation until you check them.
--
-- For new uploads (CSV import in the Table Editor) you can include `explanation` and
-- `choice_notes` columns yourself, or leave them blank and run the explain-questions
-- workflow later; it only fills questions that are still missing explanations.

alter table public.questions
  add column if not exists choice_notes jsonb,
  add column if not exists explanation_source text,
  add column if not exists answer_key_flag text;

alter table public.questions
  add constraint questions_choice_notes_is_object
    check (choice_notes is null or jsonb_typeof(choice_notes) = 'object'),
  add constraint questions_explanation_source_check
    check (explanation_source is null or explanation_source in ('author', 'ai'));

-- Let users report a wrong/unclear explanation.
alter table public.reported_questions drop constraint if exists reported_questions_reason_check;
alter table public.reported_questions
  add constraint reported_questions_reason_check
    check (reason is null or reason in ('typo', 'wrong_answer', 'bad_choices', 'missing_info', 'duplicate', 'bad_explanation', 'other'));

-- Dashboard-only helper views (not reachable from the app).
create or replace view public.questions_needing_explanations
with (security_invoker = true) as
select id, subject, question_type, set_name, topic
  from public.questions
 where (explanation is null or btrim(explanation) = '')
   and answer_key_flag is null
 order by subject, question_type, id;

create or replace view public.questions_flagged_answer_key
with (security_invoker = true) as
select id, subject, set_name, question_text, option_a, option_b, option_c, option_d, correct_answer, answer_key_flag
  from public.questions
 where answer_key_flag is not null
 order by id;

revoke all on public.questions_needing_explanations from anon, authenticated, public;
revoke all on public.questions_flagged_answer_key from anon, authenticated, public;
