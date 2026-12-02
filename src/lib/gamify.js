import { manilaToday, EXAM_SUBJECTS } from './exam';

const DAY = 86400000;

export function shiftDay(str, delta) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + delta * DAY).toISOString().slice(0, 10);
}

// Day streak from stats.history ({ 'YYYY-MM-DD': itemsAnswered }, Manila dates).
// A streak stays alive until the end of a day with no practice.
export function streakOf(history = {}, extraToday = 0, now = new Date()) {
  const today = manilaToday(now);
  const h = { ...history };
  if (extraToday) h[today] = (Number(h[today]) || 0) + extraToday;
  const activeToday = Number(h[today]) > 0;
  let current = 0;
  let d = activeToday ? today : shiftDay(today, -1);
  while (Number(h[d]) > 0) {
    current++;
    d = shiftDay(d, -1);
  }
  let best = 0;
  let run = 0;
  let prev = null;
  Object.keys(h).filter((k) => Number(h[k]) > 0).sort().forEach((k) => {
    run = prev && shiftDay(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  });
  return { current, best: Math.max(best, current), activeToday };
}

// The last 7 days ending today (Manila time).
export function lastSevenDays(history = {}, now = new Date()) {
  const today = manilaToday(now);
  return Array.from({ length: 7 }, (_, i) => {
    const date = shiftDay(today, i - 6);
    const [y, m, d] = date.split('-').map(Number);
    return {
      date,
      label: 'SMTWTFS'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
      count: Number(history[date]) || 0,
      isToday: date === today,
    };
  });
}

// ---- XP & levels (derived from existing stats, so no database changes) ----
export const XP_PER_ANSWER = 5;
export const XP_PER_CORRECT = 10;
export const xpOf = (stats) => (stats ? stats.totalQuestions * XP_PER_ANSWER + stats.correctAnswers * XP_PER_CORRECT : 0);
export const sessionXp = (total, correct) => total * XP_PER_ANSWER + correct * XP_PER_CORRECT;

const TITLES = ['Newbie', 'Apprentice', 'Technician', 'Junior Engineer', 'Engineer', 'Senior Engineer', 'Master Engineer', 'Board Topnotcher'];

export function levelInfo(xp) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  const base = 50 * (level - 1) ** 2;
  const next = 50 * level ** 2;
  return {
    level,
    title: TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))],
    xp,
    base,
    next,
    pct: Math.min(100, ((xp - base) / (next - base)) * 100),
    toNext: next - xp,
  };
}

// ---- Readiness vs the 70% passing average, weighted like the real exam ----
export function readiness(stats) {
  const rows = Object.entries(EXAM_SUBJECTS).map(([code, info]) => {
    const s = stats?.subjects?.[code];
    const total = s?.total || 0;
    return { code, name: info.name, weight: info.weight, total, acc: total ? Math.round((s.correct / total) * 100) : null };
  });
  const attempted = rows.filter((r) => r.acc !== null);
  const w = attempted.reduce((a, r) => a + r.weight, 0);
  const projected = w ? Math.round(attempted.reduce((a, r) => a + r.acc * r.weight, 0) / w) : null;
  return { rows, projected, complete: attempted.length === rows.length };
}

export function badgesOf(stats, streak) {
  const items = stats?.totalQuestions || 0;
  const acc = items ? (stats.correctAnswers / items) * 100 : 0;
  const defs = [
    ['first', 'First Steps', 'Answer your first question', items, 1],
    ['i100', 'Warming Up', 'Answer 100 questions', items, 100],
    ['i500', 'Getting Serious', 'Answer 500 questions', items, 500],
    ['i1000', 'Four Digits', 'Answer 1,000 questions', items, 1000],
    ['i2500', 'Grinder', 'Answer 2,500 questions', items, 2500],
    ['i5000', 'Unstoppable', 'Answer 5,000 questions', items, 5000],
    ['s3', 'On a Roll', '3-day streak', streak.best, 3],
    ['s7', 'Week Warrior', '7-day streak', streak.best, 7],
    ['s14', 'Fortnight Focus', '14-day streak', streak.best, 14],
    ['s30', 'Iron Habit', '30-day streak', streak.best, 30],
    ['sharp', 'Sharp Shooter', '80% accuracy over 200+ questions', items >= 200 ? acc : 0, 80],
  ];
  return defs.map(([id, label, desc, value, goal]) => ({ id, label, desc, earned: value >= goal, pct: Math.min(100, (value / goal) * 100) }));
}

export function pickMessage(pct) {
  if (pct === 100) return ['Flawless.', 'Every single one. That is board-level.'];
  if (pct >= 90) return ['Outstanding!', 'You are right where toppers are.'];
  if (pct >= 70) return ['Passing pace!', 'Keep this up and the board is yours.'];
  if (pct >= 50) return ['Solid effort.', 'Review the misses — that is where the points are.'];
  return ['Every miss is a lesson.', 'Smart Review will bring these back at the right time.'];
}
