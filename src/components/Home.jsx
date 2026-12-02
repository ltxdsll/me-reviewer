import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Check, ChevronRight, Flame, Play, RotateCcw, Target, Telescope, Timer, Zap } from 'lucide-react';
import { EXAM, daysUntil, formatDuration, manilaToday, msUntilManilaMidnight } from '../lib/exam';
import { levelInfo, lastSevenDays, readiness, streakOf, xpOf } from '../lib/gamify';
import { Bar, Btn, Card, Ring, SUBJECT_COLORS, cx } from './ui';

// Current time that refreshes at 12:00 AM Manila time and when the tab becomes visible again.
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

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Manila' }).format(new Date())) % 24;
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function Home({ surname, stats, srs, dailyGoal, onEditGoal, savedMock, actions, go }) {
  const now = useManilaDayClock();
  const daysLeft = daysUntil(EXAM.startsAt, now);
  const filingLeft = daysUntil(EXAM.filingDeadline, now);
  const filingOpen = EXAM.filingDeadline.getTime() > now.getTime();

  const history = stats?.history || {};
  const doneToday = Number(history[manilaToday(now)] || 0);
  const goalPct = dailyGoal > 0 ? Math.min(100, Math.round((doneToday / dailyGoal) * 100)) : 0;
  const goalMet = dailyGoal > 0 && doneToday >= dailyGoal;
  const streak = streakOf(history, 0, now);
  const week = lastSevenDays(history, now);
  const lv = levelInfo(xpOf(stats));
  const ready = readiness(stats);

  const rows = (srs || []).filter((r) => r.bank_total > 0);
  const dueNow = rows.reduce((s, r) => s + r.due_now, 0);
  const bank = rows.reduce((s, r) => s + r.bank_total, 0);
  const seen = rows.reduce((s, r) => s + r.seen, 0);
  const unseen = Math.max(0, bank - seen);
  const perDay = Math.ceil(unseen / Math.max(1, daysLeft - 2));
  const dueTop = [...rows].sort((a, b) => b.due_now - a.due_now)[0];

  // Weakest attempted subject => smart default for "Quick 10".
  const weakest = ready.rows.filter((r) => r.acc !== null).sort((a, b) => a.acc - b.acc)[0];
  const lastSubject = (() => { try { return localStorage.getItem('lastSubject'); } catch { return null; } })();
  const quickSubject = (lastSubject && rows.find((r) => r.subject === lastSubject)?.subject) || weakest?.code || rows[0]?.subject || 'PIPE';

  const cta = dueNow > 0
    ? { label: `Smart Review · ${Math.min(dueNow, 30)} due`, sub: `Best use of the next few minutes (${dueTop?.subject})`, run: () => actions.startDue(dueTop.subject, 30), tone: 'danger' }
    : goalMet
    ? { label: 'Bonus round · 10 questions', sub: `Daily goal done — every extra item counts (${quickSubject})`, run: () => actions.startQuiz(quickSubject, [], [], 10), tone: 'primary' }
    : { label: `Quick 10 · ${quickSubject}`, sub: doneToday ? `${dailyGoal - doneToday} to go for today's goal` : 'Start today’s streak in under 5 minutes', run: () => actions.startQuiz(quickSubject, [], [], 10), tone: 'primary' };

  const streakMsg = streak.current === 0
    ? 'Start a streak today'
    : streak.activeToday
    ? `${streak.current}-day streak — locked in for today`
    : `${streak.current}-day streak — practice today to keep it`;

  return (
    <div className="space-y-4 stagger">
      {/* greeting */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-muted">{greeting()},</div>
          <h1 className="text-[28px] leading-8 font-black tracking-tight truncate">Engr. {surname || 'Reviewer'}</h1>
        </div>
        <div
          className={cx('flex items-center gap-1.5 pl-3 pr-3.5 py-2 rounded-2xl font-black num', streak.activeToday ? 'bg-fire-soft text-fire' : 'bg-soft text-muted')}
          title={streakMsg}
        >
          <Flame className={cx('w-5 h-5', streak.activeToday && 'fill-current anim-flame')} />
          {streak.current}
        </div>
      </div>

      {savedMock && (
        <button type="button" onClick={actions.resumeMock} className="w-full text-left flex items-center gap-3 p-4 rounded-3xl bg-brand-soft border-2 border-brand/30 anim-glow">
          <Timer className="w-6 h-6 text-brand shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-black">Unfinished {savedMock.subject} mock exam</div>
            <div className="text-xs font-semibold text-muted">
              {Object.keys(savedMock.answers || {}).length}/{savedMock.questions.length} answered ·{' '}
              {savedMock.endsAt > now.getTime() ? `${formatDuration((savedMock.endsAt - now.getTime()) / 1000)} left — the clock is running` : "time's up — open to see your score"}
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-brand" />
        </button>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {/* TODAY */}
        <Card className="p-5 md:row-span-2 flex flex-col">
          <div className="flex items-center gap-5">
            <button type="button" onClick={onEditGoal} className="rounded-full active:scale-95 transition" aria-label="Change daily goal">
              <Ring value={goalPct} size={112} stroke={12} color={goalMet ? 'var(--good)' : 'var(--brand)'}>
                {goalMet ? (
                  <Check className="w-10 h-10 text-good anim-pop" strokeWidth={3} />
                ) : (
                  <div className="text-center leading-tight">
                    <div className="text-2xl font-black num">{doneToday}</div>
                    <div className="text-[11px] font-bold text-muted num">of {dailyGoal}</div>
                  </div>
                )}
              </Ring>
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider text-muted">Today</div>
              <div className="text-lg font-black leading-tight mt-0.5">{goalMet ? 'Goal crushed!' : doneToday ? 'Keep it going' : 'Ready when you are'}</div>
              <div className="text-sm text-muted mt-1">{streakMsg}</div>
            </div>
          </div>

          {/* week strip */}
          <div className="flex justify-between mt-5 px-1">
            {week.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1.5">
                <div
                  className={cx(
                    'w-9 h-9 rounded-full flex items-center justify-center transition',
                    d.count > 0 ? 'bg-fire text-white' : 'bg-soft text-muted',
                    d.isToday && 'ring-2 ring-offset-2 ring-offset-card ring-brand'
                  )}
                  title={`${d.date}: ${d.count} items`}
                >
                  {d.count > 0 ? <Flame className="w-4 h-4 fill-current" /> : <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40" />}
                </div>
                <span className={cx('text-[10px] font-black', d.isToday ? 'text-brand' : 'text-muted')}>{d.label}</span>
              </div>
            ))}
          </div>

          <div className="mt-5 md:mt-auto pt-2">
            <Btn variant={cta.tone} size="lg" className="w-full" onClick={cta.run} disabled={!rows.length && !srs}>
              {dueNow > 0 ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />} {cta.label}
            </Btn>
            <p className="text-center text-xs text-muted mt-2.5">{cta.sub}</p>
          </div>
        </Card>

        {/* COUNTDOWN */}
        <Card className="p-5 !bg-[#17171f] text-white border-0 relative overflow-hidden">
          <div className="absolute -right-6 -top-6 w-32 h-32 rounded-full bg-brand/30 blur-2xl" />
          <div className="relative flex items-center gap-2 text-[11px] font-black uppercase tracking-wider opacity-70">
            <CalendarClock className="w-4 h-4" /> Board exam · {EXAM.label}
          </div>
          <div className="relative flex items-end gap-2 mt-2">
            <span className="text-6xl font-black leading-none num">{daysLeft}</span>
            <span className="text-lg font-bold pb-1 opacity-80">{daysLeft === 1 ? 'day' : 'days'} to go</span>
          </div>
          {filingOpen && (
            <div className={cx('relative mt-3 inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-full', filingLeft <= 14 ? 'bg-bad text-white' : 'bg-white/15')}>
              {filingLeft <= 14 && <AlertTriangle className="w-3 h-3" />} PRC filing closes {EXAM.filingDeadlineLabel} ({filingLeft}d)
            </div>
          )}
        </Card>

        {/* LEVEL */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gold-soft text-gold flex items-center justify-center font-black text-lg num">{lv.level}</div>
              <div>
                <div className="font-black leading-tight">{lv.title}</div>
                <div className="text-xs font-semibold text-muted num">{lv.xp.toLocaleString()} XP</div>
              </div>
            </div>
            <div className="text-xs font-bold text-muted flex items-center gap-1 num"><Zap className="w-3.5 h-3.5 text-gold fill-current" /> {lv.toNext} to level {lv.level + 1}</div>
          </div>
          <Bar value={lv.pct} color="var(--gold)" height={10} />
        </Card>
      </div>

      {/* READINESS */}
      <Card className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 font-black"><Target className="w-5 h-5 text-brand" /> Board readiness</div>
            <p className="text-xs text-muted mt-0.5">Your practice accuracy vs the {EXAM.passingAverage}% passing average</p>
          </div>
          {ready.projected !== null && (
            <div className={cx('text-right font-black num text-2xl', ready.projected >= EXAM.passingAverage ? 'text-good' : ready.projected >= EXAM.subjectMinimum ? 'text-gold' : 'text-bad')}>
              {ready.projected}%
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">{ready.complete ? 'projected avg' : 'so far'}</div>
            </div>
          )}
        </div>
        <div className="space-y-3.5">
          {ready.rows.map((r) => (
            <button key={r.code} type="button" onClick={() => go('practice', r.code)} className="w-full text-left group">
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className="font-extrabold">{r.code} <span className="font-semibold text-muted text-xs">· {r.name} · {r.weight}%</span></span>
                <span className="font-black num flex items-center gap-1">
                  {r.acc === null ? <span className="text-muted text-xs font-bold">not started</span> : `${r.acc}%`}
                  <ChevronRight className="w-4 h-4 text-muted group-hover:translate-x-0.5 transition" />
                </span>
              </div>
              <Bar value={r.acc ?? 0} color={SUBJECT_COLORS[r.code]} height={8} mark={EXAM.passingAverage} />
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted mt-3.5">The line marks {EXAM.passingAverage}%. You need a {EXAM.passingAverage}% average with no subject below {EXAM.subjectMinimum}%.</p>
      </Card>

      {/* COVERAGE */}
      {srs && bank > 0 && (
        <Card className="p-5 flex items-center gap-4">
          <Ring value={(seen / bank) * 100} size={64} stroke={8} color="var(--gold)">
            <span className="text-sm font-black num">{Math.round((seen / bank) * 100)}%</span>
          </Ring>
          <div className="min-w-0">
            <div className="font-black flex items-center gap-1.5"><Telescope className="w-4 h-4 text-gold" /> Question bank coverage</div>
            <div className="text-xs text-muted mt-0.5 num">{seen.toLocaleString()} of {bank.toLocaleString()} attempted</div>
            {unseen > 0 && daysLeft > 0 && <div className="text-xs font-bold text-gold mt-1">~{perDay} new/day to see them all before the exam</div>}
          </div>
        </Card>
      )}
    </div>
  );
}
