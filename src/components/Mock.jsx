import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Flag, Grid3x3, Send, TriangleAlert } from 'lucide-react';
import { EXAM_SUBJECTS, formatDuration } from '../lib/exam';
import { saveMock } from '../lib/mockExam';
import { sfx } from '../lib/fx';
import ReportSheet from './ReportSheet';
import { Btn, Sheet, cx } from './ui';

// Exam-style session: one clock for the whole exam, answers can be changed,
// questions can be flagged, and nothing is marked until you submit.
export default function Mock({ userId, initialState, onSubmit, onExit }) {
  const [state, setState] = useState(initialState);
  const [now, setNow] = useState(() => Date.now());
  const [showMap, setShowMap] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const submitted = useRef(false);

  const { questions, answers, flags, current, endsAt, subject } = state;
  const q = questions[current];
  const total = questions.length;
  const answeredCount = Object.keys(answers).length;
  const remaining = Math.max(0, Math.round((endsAt - now) / 1000));

  useEffect(() => {
    if (!submitted.current) saveMock(userId, state);
  }, [userId, state]);

  const submit = (timedOut = false) => {
    if (submitted.current) return;
    submitted.current = true;
    onSubmit(state, { timedOut });
  };

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (remaining <= 0) submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const goTo = (i) => setState((p) => ({ ...p, current: Math.max(0, Math.min(total - 1, i)) }));
  const choose = (key) => {
    sfx('tap');
    setState((p) => ({ ...p, answers: { ...p.answers, [p.current]: key } }));
  };
  const toggleFlag = () =>
    setState((p) => ({ ...p, flags: p.flags.includes(p.current) ? p.flags.filter((i) => i !== p.current) : [...p.flags, p.current] }));

  useEffect(() => {
    const onKey = (e) => {
      if (confirming || reportOpen || ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const i = ['1', '2', '3', '4'].indexOf(e.key);
      if (i !== -1 && q.choices[i]) choose(q.choices[i].key);
      else if (e.key === 'ArrowRight') goTo(current + 1);
      else if (e.key === 'ArrowLeft') goTo(current - 1);
      else if (e.key === 'f' || e.key === 'F') toggleFlag();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, q, confirming, reportOpen, total]);

  const flagged = flags.includes(current);
  const unanswered = total - answeredCount;
  const timerTone = remaining > 1800 ? 'text-ink' : remaining > 600 ? 'text-fire' : 'text-bad';

  return (
    <div className="screen fixed inset-0 z-40 bg-bg flex flex-col anim-fade">
      <div className="shrink-0 px-4 pt-[max(calc(var(--safe-t)+4px),12px)] pb-2 max-w-2xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <span className="px-2 py-1 rounded-lg text-[11px] font-black bg-brand text-white">MOCK</span>
          <span className="font-extrabold text-sm truncate" title={EXAM_SUBJECTS[subject]?.name}>{subject}</span>
          <span className="text-xs font-bold text-muted">{answeredCount}/{total}</span>
          <div className={cx('ml-auto flex items-center gap-1.5 font-black text-lg num', timerTone)}>
            <Clock className="w-5 h-5" /> {formatDuration(remaining)}
          </div>
        </div>
        <div className="h-2 rounded-full bg-soft overflow-hidden mt-2.5">
          <div className="h-full rounded-full bg-brand transition-all duration-300" style={{ width: `${(answeredCount / total) * 100}%` }} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-black uppercase tracking-wider text-muted">Question {current + 1} of {total}</span>
            <div className="flex gap-1">
              <button type="button" onClick={() => setReportOpen(true)} className="p-2 rounded-xl text-muted hover:text-bad hover:bg-soft" title="Report a problem">
                <TriangleAlert className="w-[18px] h-[18px]" />
              </button>
              <button type="button" onClick={toggleFlag} className={cx('flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-extrabold', flagged ? 'bg-gold-soft text-gold' : 'text-muted hover:bg-soft')} title="Flag (F)">
                <Flag className={cx('w-4 h-4', flagged && 'fill-current')} /> {flagged ? 'Flagged' : 'Flag'}
              </button>
            </div>
          </div>
          <div key={current} className="anim-rise">
            <h2 className="text-[19px] max-[360px]:text-[17px] sm:text-xl font-extrabold leading-snug whitespace-pre-line mb-4">{q.question_text}</h2>
            <div className="space-y-2.5">
              {q.choices.map((c, i) => {
                const sel = answers[current] === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => choose(c.key)}
                    className={cx('w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-start gap-3 active:scale-[.99]', sel ? 'bg-brand-soft border-brand' : 'bg-card border-line hover:border-brand/50')}
                  >
                    <span className={cx('w-8 h-8 rounded-xl flex items-center justify-center text-sm font-black shrink-0 border-2', sel ? 'bg-brand border-brand text-white' : 'border-line text-muted')}>
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className={cx('flex-1 pt-1 text-[15px] leading-snug', sel ? 'font-bold' : 'font-semibold')}>{c.text}</span>
                    <kbd className="hidden md:block text-[10px] font-mono text-muted border border-line rounded px-1.5 mt-1.5">{i + 1}</kbd>
                  </button>
                );
              })}
            </div>
          </div>

          {showMap && (
            <div className="mt-6 p-4 rounded-3xl bg-card border border-line anim-pop">
              <div className="flex items-center justify-between mb-3 text-xs font-bold text-muted">
                <span>Question map</span>
                <span className="flex items-center gap-3">
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-brand" /> answered</span>
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded ring-2 ring-gold" /> flagged</span>
                </span>
              </div>
              <div className="grid grid-cols-8 sm:grid-cols-10 gap-1.5">
                {questions.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { goTo(i); setShowMap(false); }}
                    className={cx(
                      'aspect-square rounded-lg text-[11px] font-black transition',
                      answers[i] != null ? 'bg-brand text-white' : 'bg-soft text-muted',
                      flags.includes(i) && 'ring-2 ring-gold',
                      i === current && 'outline-2 outline-ink'
                    )}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-line bg-bg pb-safe">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-2">
          <Btn variant="soft" size="sm" onClick={() => goTo(current - 1)} disabled={current === 0} aria-label="Previous" className="!px-3 !py-3"><ChevronLeft className="w-5 h-5" /></Btn>
          <Btn variant={showMap ? 'primary' : 'soft'} size="sm" onClick={() => setShowMap((v) => !v)} className="!py-3"><Grid3x3 className="w-4 h-4" /> Map</Btn>
          <Btn variant="soft" size="sm" onClick={() => goTo(current + 1)} disabled={current === total - 1} aria-label="Next" className="!px-3 !py-3"><ChevronRight className="w-5 h-5" /></Btn>
          <Btn variant="ghost" size="sm" onClick={onExit} className="ml-auto" title="Leave for now — the timer keeps running">Leave</Btn>
          <Btn size="sm" onClick={() => setConfirming(true)} className="!py-3"><Send className="w-4 h-4" /> Submit</Btn>
        </div>
      </div>

      <Sheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Submit mock exam?"
        footer={
          <div className="flex gap-2">
            <Btn variant="soft" className="flex-1" onClick={() => setConfirming(false)}>Keep going</Btn>
            <Btn className="flex-1" onClick={() => submit(false)}>Submit now</Btn>
          </div>
        }
      >
        <ul className="text-sm space-y-1.5">
          <li><b>{answeredCount}</b> of {total} answered</li>
          {unanswered > 0 && <li className="text-bad font-bold">{unanswered} unanswered (counted as wrong)</li>}
          {flags.length > 0 && <li className="text-gold font-bold">{flags.length} flagged for review</li>}
          <li className="text-muted">{formatDuration(remaining)} left on the clock</li>
        </ul>
      </Sheet>
      {reportOpen && <ReportSheet question={q} onClose={() => setReportOpen(false)} />}
    </div>
  );
}
