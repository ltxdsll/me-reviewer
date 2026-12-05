import { useEffect, useState } from 'react';
import { Award, Check, ChevronDown, CloudOff, Flame, LoaderCircle, RefreshCw, Target, TrendingUp, X, Zap } from 'lucide-react';
import { EXAM, EXAM_SUBJECTS, formatDuration } from '../lib/exam';
import { confetti, sfx } from '../lib/fx';
import { levelInfo, pickMessage, sessionXp, streakOf } from '../lib/gamify';
import { Bar, Btn, CountUp, Explanation, Ring, WhyWrong, cx } from './ui';

function MockVerdict({ mock, pct }) {
  const level = pct >= EXAM.passingAverage ? 'pass' : pct >= EXAM.subjectMinimum ? 'close' : 'low';
  const tone = { pass: 'bg-good-soft text-good-deep dark:text-good', close: 'bg-gold-soft text-gold', low: 'bg-bad-soft text-bad' }[level];
  const text = {
    pass: `On passing pace — at or above the ${EXAM.passingAverage}% general average.`,
    close: `Above the ${EXAM.subjectMinimum}% subject minimum, but below the ${EXAM.passingAverage}% needed to pass.`,
    low: `Below the ${EXAM.subjectMinimum}% minimum for a subject. Focus your reviews here.`,
  }[level];
  return (
    <div className={cx('p-4 rounded-2xl text-sm anim-rise', tone)}>
      <div className="font-black flex items-center gap-2"><Award className="w-5 h-5" /> Mock · {EXAM_SUBJECTS[mock.subject]?.name || mock.subject}</div>
      <p className="mt-1 font-semibold">{text}</p>
      <p className="mt-1 opacity-80 font-semibold">
        Time used {formatDuration(mock.timeUsedSec)}{mock.timedOut ? ' (time ran out)' : ''}{mock.unanswered > 0 ? ` · ${mock.unanswered} unanswered` : ''}
      </p>
    </div>
  );
}

function SaveStatus({ status, onRetry }) {
  if (status === 'saving') return <div className="flex items-center justify-center gap-2 text-xs font-bold text-muted"><LoaderCircle className="w-4 h-4 animate-spin" /> Saving…</div>;
  if (status === 'saved') return <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-good"><Check className="w-4 h-4" strokeWidth={3} /> Saved to your history</div>;
  if (status === 'pending')
    return (
      <div className="p-3 rounded-2xl bg-gold-soft text-sm text-center">
        <div className="font-extrabold flex items-center justify-center gap-2"><CloudOff className="w-4 h-4" /> Couldn't reach the server</div>
        <p className="text-xs mt-1 opacity-80">Kept on this device — it uploads automatically when you're back online.</p>
        <Btn size="sm" onClick={onRetry} className="mt-2"><RefreshCw className="w-4 h-4" /> Try again</Btn>
      </div>
    );
  return null;
}

export default function Results({ results, score, bestCombo, before, dailyGoal, saveStatus, onRetrySave, onHome, onAgain, mock }) {
  const total = results.length;
  const pct = total ? Math.round((score / total) * 100) : 0;
  const missed = results.filter((r) => !r.isCorrect);
  const right = results.filter((r) => r.isCorrect);
  const [title, sub] = pickMessage(pct);
  const [showRight, setShowRight] = useState(false);

  const gain = sessionXp(total, score);
  const lvBefore = levelInfo(before.xp);
  const lvAfter = levelInfo(before.xp + gain);
  const leveled = lvAfter.level > lvBefore.level;
  const streakBefore = streakOf(before.history);
  const streakAfter = streakOf(before.history, total);
  const doneToday = (before.doneToday || 0) + total;
  const goalMet = dailyGoal > 0 && doneToday >= dailyGoal;
  const goalJustMet = goalMet && (before.doneToday || 0) < dailyGoal;
  const streakExtended = streakAfter.current > streakBefore.current;

  useEffect(() => {
    if (pct >= 70 || leveled || goalJustMet) {
      const t = setTimeout(() => {
        confetti(pct === 100 ? 160 : 100);
        sfx('win');
      }, 350);
      return () => clearTimeout(t);
    }
  }, [pct, leveled, goalJustMet]);

  return (
    <div className="screen fixed inset-0 z-40 bg-bg flex flex-col anim-fade">
      <div className="flex-1 overflow-y-auto">
      <div className="max-w-xl mx-auto px-4 pt-[max(calc(var(--safe-t)+8px),24px)] pb-6">
        <div className="text-center mb-6 anim-pop">
          <div className="text-[11px] font-black uppercase tracking-[.2em] text-muted mb-3">{mock ? 'Mock exam submitted' : 'Session complete'}</div>
          <div className="flex justify-center mb-4">
            <Ring value={pct} size={150} stroke={14} color={pct >= 70 ? 'var(--good)' : pct >= 50 ? 'var(--gold)' : 'var(--bad)'}>
              <div className="text-center">
                <CountUp to={pct} suffix="%" className="text-4xl font-black" />
                <div className="text-xs font-bold text-muted num">{score}/{total}</div>
              </div>
            </Ring>
          </div>
          <h1 className="text-2xl font-black tracking-tight">{title}</h1>
          <p className="text-sm text-muted mt-1">{sub}</p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mb-3 stagger">
          <div className="p-3 rounded-2xl bg-gold-soft text-center">
            <Zap className="w-5 h-5 text-gold mx-auto fill-current" />
            <div className="text-xl font-black text-gold mt-1">+<CountUp to={gain} /></div>
            <div className="text-[10px] font-black uppercase tracking-wider text-muted">XP</div>
          </div>
          <div className="p-3 rounded-2xl bg-fire-soft text-center">
            <Flame className="w-5 h-5 text-fire mx-auto anim-flame" />
            <div className="text-xl font-black text-fire mt-1 num">{streakAfter.current}</div>
            <div className="text-[10px] font-black uppercase tracking-wider text-muted">{streakExtended ? 'Streak +1!' : 'Day streak'}</div>
          </div>
          <div className="p-3 rounded-2xl bg-brand-soft text-center">
            <Target className="w-5 h-5 text-brand mx-auto" />
            <div className="text-xl font-black text-brand mt-1 num">{Math.min(doneToday, dailyGoal)}/{dailyGoal}</div>
            <div className="text-[10px] font-black uppercase tracking-wider text-muted">{goalMet ? 'Goal hit!' : 'Daily goal'}</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-line mb-3 anim-rise">
          <div className="flex items-center justify-between text-sm font-black mb-2">
            <span>{leveled ? `Level up! Level ${lvAfter.level}` : `Level ${lvAfter.level}`} · {lvAfter.title}</span>
            <span className="text-xs text-muted num">{lvAfter.toNext} XP to next</span>
          </div>
          <Bar value={lvAfter.pct} color="var(--gold)" height={10} />
        </div>

        {(bestCombo >= 3 || mock) && (
          <div className="mb-3 space-y-3">
            {bestCombo >= 3 && (
              <div className="p-3 rounded-2xl bg-card border border-line flex items-center gap-2 text-sm font-bold">
                <TrendingUp className="w-4 h-4 text-fire" /> Best run this session: {bestCombo} in a row
              </div>
            )}
            {mock && <MockVerdict mock={mock} pct={pct} />}
          </div>
        )}

        <SaveStatus status={saveStatus} onRetry={onRetrySave} />

        {missed.length > 0 && (
          <section className="mt-6">
            <h2 className="font-black text-lg mb-3 flex items-center gap-2"><X className="w-5 h-5 text-bad" strokeWidth={3} /> Review ({missed.length})</h2>
            <div className="space-y-3">
              {missed.map((r, i) => (
                <div key={i} className="p-4 rounded-2xl bg-card border border-line border-l-4 border-l-bad">
                  <div className="font-bold text-[15px] whitespace-pre-line mb-3">{r.question.question_text}</div>
                  <div className="text-sm space-y-1">
                    <div className="text-bad line-through opacity-80">{r.userAnswer || (mock ? 'No answer' : 'Skipped / timed out')}</div>
                    <div className="text-good-deep dark:text-good font-extrabold">{r.question.correct_text}</div>
                  </div>
                  <WhyWrong res={r} />
                  <Explanation text={r.question.explanation} source={r.question.explanation_source} className="mt-3" />
                </div>
              ))}
            </div>
          </section>
        )}

        {right.length > 0 && (
          <section className="mt-6">
            <button type="button" onClick={() => setShowRight((v) => !v)} className="w-full flex items-center justify-between font-black text-lg mb-3">
              <span className="flex items-center gap-2"><Check className="w-5 h-5 text-good" strokeWidth={3} /> Correct ({right.length})</span>
              <ChevronDown className={cx('w-5 h-5 text-muted transition-transform', showRight && 'rotate-180')} />
            </button>
            {showRight && (
              <div className="space-y-3 anim-rise">
                {right.map((r, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-card border border-line border-l-4 border-l-good">
                    <div className="font-bold text-[15px] whitespace-pre-line mb-2">{r.question.question_text}</div>
                    <div className="text-sm font-bold text-good-deep dark:text-good">{r.userAnswer}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      </div>

      <div className="shrink-0 bg-bg border-t border-line pb-safe">
        <div className="max-w-xl mx-auto px-4 py-3 flex gap-2.5">
          <Btn variant="soft" size="lg" className="flex-1" onClick={onHome}>Home</Btn>
          {onAgain && <Btn size="lg" className="flex-[1.6]" onClick={onAgain}>Keep the streak going</Btn>}
        </div>
      </div>
    </div>
  );
}
