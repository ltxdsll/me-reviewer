---
name: explain-questions
description: Draft explanations for MELE Reviewer questions in Supabase — why the correct answer is right and a short note on why each wrong choice is wrong. Use when the user asks to explain questions, fill missing explanations, or after uploading new questions. Optional args: a subject (PIPE/MDSP/MESL), a set name, a count, or question ids.
---

# Explain questions (MELE Reviewer)

Fills `questions.explanation` and `questions.choice_notes` for questions that don't have them yet,
using the Supabase connector (project `ME-Review-Portal`, id `mkwrgbevgbyuaxvasxfr`).
Never overwrites explanations that already exist.

## Columns

| column | content |
|---|---|
| `explanation` | Why the correct answer is right. Elements: 1–3 sentences (≤ 350 chars). Problem Solving: the key formula and the main steps with numbers (≤ 600 chars). |
| `choice_notes` | JSON object keyed by the ORIGINAL letter of each WRONG choice: `{"A": "...", "C": "...", "D": "..."}`. One sentence each, ≤ 170 chars. Omit the correct letter. |
| `explanation_source` | Always `'ai'` when you draft it. (The owner changes it to `'author'` after checking.) |
| `answer_key_flag` | Set instead of explaining when the answer key looks wrong or the question is broken. |

## Steps

1. **Pick a batch** (25 questions, or what the user asked for):
   ```sql
   select id, subject, question_type, topic, question_text, option_a, option_b, option_c, option_d, correct_answer
     from questions
    where (explanation is null or btrim(explanation) = '') and answer_key_flag is null
    -- and subject = 'PIPE'  /  and set_name = '...'  /  and id in (...)
    order by id
    limit 25;
   ```
2. **Solve each question yourself first**, before looking at what the key says matters.
   - Problem Solving: actually compute the answer. Keep units consistent (SI, g = 9.81 m/s², ρ_water = 1000 kg/m³ unless given).
   - If your answer disagrees with `correct_answer` beyond rounding, or two choices are identical, or the question is
     missing data: **do not write an explanation**. Set `answer_key_flag` to a short reason, e.g.
     `'computed 41.2 m (matches C), key says A'` or `'choices B and D identical'`.
3. **Write the notes** following the rules below.
4. **Save the batch with one statement** (dollar-quoting avoids escaping apostrophes):
   ```sql
   update questions q
      set explanation = v.explanation,
          choice_notes = v.notes::jsonb,
          explanation_source = 'ai'
     from (values
       (2065, $e$The compressor raises the refrigerant's pressure and temperature so it can reject heat in the condenser.$e$,
              $n${"A": "The condenser rejects heat and liquefies the refrigerant; it doesn't compress it.", "C": "...", "D": "..."}$n$)
       -- , (id, $e$...$e$, $n${...}$n$)
     ) as v(id, explanation, notes)
    where q.id = v.id and (q.explanation is null or btrim(q.explanation) = '');
   ```
   Flags:
   ```sql
   update questions set answer_key_flag = $f$computed 41.2 m (matches C), key says A$f$ where id = 123;
   ```
5. **Verify**: `select count(*) from questions_needing_explanations;` and spot-check 2 rows.
6. **Report** to the user: how many explained, how many flagged (list ids + reasons), how many remain.
   Flagged questions are listed in the `questions_flagged_answer_key` view; after the owner fixes the key
   they clear `answer_key_flag` and the question becomes eligible again.

## Writing rules

- **Explain relative to the question.** Say what the wrong choice actually is/does and why that doesn't answer
  *this* question. Good: "The condenser rejects heat and liquefies the refrigerant; it doesn't compress it."
  Bad: "This is incorrect."
- **Never refer to letters or positions** ("option B", "the first choice") — choices are shuffled in the app.
  Refer to the content ("36 m", "the condenser").
- **Numeric distractors**: name a specific mistake only if you checked that the mistake produces that exact value
  (within rounding), e.g. "36 m comes from forgetting the 66% efficiency." Otherwise write what the correct
  calculation gives: "Too high — the energy balance gives about 33 m."
- "None of these" / "All of the above" style choices: say why they don't apply given the correct answer.
- Plain text only (no Markdown, no LaTeX). Use ×, ², ³, √, π, ° characters where helpful.
- Be factual and textbook-standard (Philippine ME board context, SI units). If unsure about a fact, flag rather than guess.
- Keep it short — students read this between questions.
