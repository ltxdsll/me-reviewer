import { useEffect, useState } from 'react';
import { CalendarClock, Target, RotateCcw, Telescope, Pencil, Check, AlertTriangle } from 'lucide-react';
import { EXAM, daysUntil, manilaToday, msUntilManilaMidnight } from '../lib/exam';

// Current time that refreshes at 12:00 AM Manila time (and when the tab comes
// back into view, since timers can stall while a phone/laptop sleeps).
function useManilaDayClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, msUntilManilaMidnight() + 1000);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
        schedule();
      }
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}

const GOAL_PRESETS = [25, 50, 100, 150];

function Tile({ icon: Icon, accent, children }) {
  return (
    <div className="bg-white dark:bg-slate-900 md:bg-slate-50/80 md:dark:bg-slate-800/50 p-3 sm:p-4 rounded-2xl md:rounded-xl border border-slate-200 dark:border-slate-800 md:border-slate-200/70 md:dark:border-slate-700/60 shadow-sm md:shadow-none flex gap-3.5 min-w-0">
      <div className={`hidden sm:block p-2.5 rounded-xl shrink-0 h-fit ${accent}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export default function ExamPlanner({ stats, srsSummary, dailyGoal, onChangeDailyGoal, onReviewDue }) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(dailyGoal));

  const now = useManilaDayClock();
  const daysLeft = daysUntil(EXAM.startsAt, now);
  const filingDaysLeft = daysUntil(EXAM.filingDeadline, now);
  const filingOpen = EXAM.filingDeadline.getTime() > now.getTime();

  const doneToday = Number(stats?.history?.[manilaToday(now)] || 0);
  const goalPct = dailyGoal > 0 ? Math.min(100, Math.round((doneToday / dailyGoal) * 100)) : 0;
  const goalMet = dailyGoal > 0 && doneToday >= dailyGoal;

  const rows = (srsSummary || []).filter((r) => r.bank_total > 0);
  const dueNow = rows.reduce((sum, r) => sum + r.due_now, 0);
  const bankTotal = rows.reduce((sum, r) => sum + r.bank_total, 0);
  const seen = rows.reduce((sum, r) => sum + r.seen, 0);
  const unseen = Math.max(0, bankTotal - seen);
  // Leave the last 2 days before the exam for rest and light review.
  const studyDays = Math.max(1, daysLeft - 2);
  const perDay = Math.ceil(unseen / studyDays);

  const saveGoal = (value) => {
    const n = Math.max(5, Math.min(500, Math.round(Number(value) || 0)));
    onChangeDailyGoal(n);
    setGoalDraft(String(n));
    setEditingGoal(false);
  };

  return (
    <div className="md:col-span-2 grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3.5 md:bg-white md:dark:bg-slate-900 md:p-6 md:rounded-2xl md:border md:border-slate-200 md:dark:border-slate-800 md:shadow-sm">
      {/* Countdown */}
      <Tile icon={CalendarClock} accent="bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-400">
        <div className="text-xl sm:text-2xl xl:text-3xl font-black text-slate-800 dark:text-white leading-tight">
          {daysLeft} {daysLeft === 1 ? 'day' : 'days'}
        </div>
        <div className="font-semibold text-[11px] sm:text-xs xl:text-sm text-slate-500 dark:text-slate-400">
          until the board exam · {EXAM.label}
        </div>
        {filingOpen && (
          <div
            className={`mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
              filingDaysLeft <= 14
                ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/30'
                : 'bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30'
            }`}
          >
            {filingDaysLeft <= 14 && <AlertTriangle className="w-3 h-3" />}
            PRC filing closes {EXAM.filingDeadlineLabel} ({filingDaysLeft}d)
          </div>
        )}
      </Tile>

      {/* Daily goal */}
      <Tile
        icon={goalMet ? Check : Target}
        accent={goalMet ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400'}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xl sm:text-2xl xl:text-3xl font-black text-slate-800 dark:text-white leading-tight">
              {doneToday}
              <span className="text-base font-bold text-slate-400"> / {dailyGoal}</span>
            </div>
            <div className="font-semibold text-[11px] sm:text-xs xl:text-sm text-slate-500 dark:text-slate-400">
              {goalMet ? 'Daily goal reached!' : 'items answered today'}
            </div>
          </div>
          {!editingGoal && (
            <button
              type="button"
              onClick={() => { setGoalDraft(String(dailyGoal)); setEditingGoal(true); }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Change daily goal"
              aria-label="Change daily goal"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
        </div>
        {editingGoal ? (
          <form
            className="mt-2 flex flex-wrap items-center gap-1.5"
            onSubmit={(e) => { e.preventDefault(); saveGoal(goalDraft); }}
          >
            {GOAL_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => saveGoal(n)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition ${
                  n === dailyGoal
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                {n}
              </button>
            ))}
            <input
              type="number"
              min={5}
              max={500}
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs"
              aria-label="Custom daily goal"
            />
            <button type="submit" className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold">
              Save
            </button>
          </form>
        ) : (
          <div className="mt-2 w-full bg-slate-100 dark:bg-slate-800 md:bg-slate-200/70 md:dark:bg-slate-900 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full transition-all ${goalMet ? 'bg-emerald-500' : 'bg-blue-500'}`}
              style={{ width: `${goalPct}%` }}
            />
          </div>
        )}
      </Tile>

      {/* Due reviews */}
      <Tile icon={RotateCcw} accent="bg-red-50 dark:bg-red-900/20 text-red-500">
        <div className="text-xl sm:text-2xl xl:text-3xl font-black text-slate-800 dark:text-white leading-tight">
          {srsSummary ? dueNow.toLocaleString() : '—'}
        </div>
        <div className="font-semibold text-[11px] sm:text-xs xl:text-sm text-slate-500 dark:text-slate-400">
          {dueNow === 1 ? 'question' : 'questions'} due for review
        </div>
        {dueNow > 0 && (
          <button
            type="button"
            onClick={onReviewDue}
            className="mt-2 text-xs font-bold text-red-600 dark:text-red-400 hover:underline"
          >
            Review now →
          </button>
        )}
      </Tile>

      {/* Coverage */}
      <Tile icon={Telescope} accent="bg-amber-50 dark:bg-amber-900/20 text-amber-500">
        <div className="text-xl sm:text-2xl xl:text-3xl font-black text-slate-800 dark:text-white leading-tight">
          {srsSummary ? `${bankTotal ? Math.round((seen / bankTotal) * 100) : 0}%` : '—'}
        </div>
        <div className="font-semibold text-[11px] sm:text-xs xl:text-sm text-slate-500 dark:text-slate-400">
          of the bank attempted ({seen.toLocaleString()} / {bankTotal.toLocaleString()})
        </div>
        {srsSummary && unseen > 0 && daysLeft > 0 && (
          <div className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            ~{perDay}/day new items to see them all before the exam
          </div>
        )}
      </Tile>
    </div>
  );
}
