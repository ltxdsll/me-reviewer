import { supabase } from '../supabaseClient';

// Fair (Fisher–Yates) shuffle. Returns a new array.
export function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Turns a raw `questions` row into what the quiz/flashcard screens use.
// Choices keep their original letter, so the answer is checked by letter, not by
// text: two choices with the same wording can no longer both count as correct.
export function formatQuestion(q) {
  const correctKey = String(q.correct_answer ?? '').trim().toUpperCase();
  const choices = shuffle(
    ['A', 'B', 'C', 'D'].map((key) => ({
      key,
      text: q[`option_${key.toLowerCase()}`],
      // Short note on why this choice is right/wrong (questions.choice_notes), if written.
      note: q.choice_notes && typeof q.choice_notes === 'object' ? q.choice_notes[key] || null : null,
    }))
  );
  const correct = choices.find((c) => c.key === correctKey);
  return {
    ...q,
    choices,
    correct_key: correctKey,
    correct_text: correct ? correct.text : '',
  };
}

export async function saveBookmark(question) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('You are signed out. Please log in again.');
  const { error } = await supabase.from('saved_items').insert({
    user_id: session.user.id,
    question_id: question.id ?? null,
    question_text: question.question_text,
    correct_text: question.correct_text,
    subject: question.subject,
  });
  if (error) throw error;
}

export async function submitReport(question, reason, note) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('You are signed out. Please log in again.');
  const { error } = await supabase.from('reported_questions').insert({
    user_id: session.user.id,
    question_id: question.id ?? null,
    question_text: question.question_text,
    reason,
    note: note?.trim() ? note.trim().slice(0, 500) : null,
  });
  if (error) throw error;
}
