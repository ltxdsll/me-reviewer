import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Flag, Grid3x3, AlertTriangle, Send, X } from 'lucide-react';
import ReportDialog from './ReportDialog';
import { EXAM_SUBJECTS, formatDuration } from '../lib/exam';
import { saveMock } from '../lib/mockExam';

// Exam-style session: one countdown for the whole exam, answers can be changed,
// questions can be flagged, and nothing is marked right or wrong until submission.
export default function MockExam({ userId, initialState, onSubmit, onExit }) {
  const [state, setState] = useState(initialState);
  const [now, setNow] = useState(() => Date.now());
  const [showMap, setShowMap] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const submittedRef = useRef(false);

  const { questions, answers, flags, current, endsAt, subject } = state;
  const q = questions[current];
  const total = questions.length;
  const answeredCount = Object.keys(answers).length;
  const remainingSec = Math.max(0, Math.round((endsAt - now) / 1000));

  // Persist every change so the exam survives refreshes.
  useEffect(() => {
    if (!submittedRef.current) saveMock(userId, state);
  }, [userId, state]);

  const submit = (timedOut = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    onSubmit(state, { timedOut });
  };

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (remainingSec <= 0) submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec]);

  const update = (patch) => setState((prev) => ({ ...prev, ...patch }));
  const goTo = (i) => update({ current: Math.max(0, Math.min(total - 1, i)) });
  const choose = (key) =>
    setState((prev) => ({ ...prev, answers: { ...prev.answers, [prev.current]: key } }));
  const toggleFlag = () =>
    setState((prev) => ({
      ...prev,
      flags: prev.flags.includes(prev.current)
        ? prev.flags.filter((i) => i !== prev.current)
        : [...prev.flags, prev.current],
    }));

  useEffect(() => {
    const onKey = (e) => {
      if (confirming || reportOpen) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx !== -1 && q.choices[idx]) choose(q.choices[idx].key);
      else if (e.key === 'ArrowRight') goTo(current + 1);
      else if (e.key === 'ArrowLeft') goTo(current - 1);
      else if (e.key === 'f' || e.key === 'F') toggleFlag();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, q, confirming, reportOpen, total]);

  const isFlagged = flags.includes(current);
  const unanswered = total - answeredCount;
  const timerColor =
    remainingSec > 1800 ? 'text-slate-700 dark:text-slate-200' : remainingSec > 600 ? 'text-amber-500' : 'text-red-500';

  return (
    <div className="max-w-3xl mx-auto w-full flex flex-col h-full animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 md:p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 mb-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2.5 py-1 rounded-md text-xs font-black bg-violet-600 text-white">MOCK</span>
          <span className="font-semibold text-violet-700 dark:text-violet-300 text-sm truncate" title={EXAM_SUBJECTS[subject]?.name}>
            {subject}
          </span>
          <span className="hidden sm:inline text-xs font-bold text-slate-400">
            {answeredCount}/{total} answered
          </span>
        </div>
        <div className={`flex items-center gap-1.5 font-mono text-lg md:text-xl font-bold ${timerColor}`}>
          <Clock className="w-5 h-5" />
          {formatDuration(remainingSec)}
        </div>
      </div>

      {/* Progress */}
      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mb-4 shrink-0">
        <div className="h-full bg-violet-500 transition-all" style={{ width: `${(answeredCount / total) * 100}%` }} />
      </div>

      <div className="flex-1 pb-6">
        {/* Question */}
        <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl border-2 border-slate-200 dark:border-slate-800 shadow-sm mb-5">
          <div className="flex items-center justify-between gap-2 -mt-2 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Question {current + 1} of {total}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title="Report Erroneous Question"
              >
                <AlertTriangle className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={toggleFlag}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold transition ${
                  isFlagged
                    ? 'text-amber-600 bg-amber-50 dark:bg-amber-900/20'
                    : 'text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Flag to come back later (F)"
              >
                <Flag className={`w-4 h-4 ${isFlagged ? 'fill-current' : ''}`} />
                <span className="hidden sm:inline">{isFlagged ? 'Flagged' : 'Flag'}</span>
              </button>
            </div>
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-slate-800 dark:text-white leading-relaxed whitespace-pre-line">
            {q.question_text}
          </h2>
        </div>

        {/* Choices */}
        <div className="space-y-3">
          {q.choices.map((choice, idx) => {
            const selected = answers[current] === choice.key;
            return (
              <button
                key={choice.key}
                type="button"
                onClick={() => choose(choice.key)}
                className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start ${
                  selected
                    ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20 text-violet-900 dark:text-violet-200 font-bold'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-violet-300 dark:hover:border-violet-500 font-medium'
                }`}
              >
                <div className="font-bold mr-4 shrink-0 flex items-center gap-2">
                  <span>{String.fromCharCode(65 + idx)}.</span>
                  <kbd className="hidden md:inline-block text-[10px] font-mono border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-400 px-1.5 rounded">
                    {idx + 1}
                  </kbd>
                </div>
                <div className="pt-0.5">{choice.text}</div>
              </button>
            );
          })}
        </div>

        {/* Question map */}
        {showMap && (
          <div className="mt-6 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-3 text-xs font-bold text-slate-500 dark:text-slate-400">
              <span>Question map</span>
              <span className="flex items-center gap-3">
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-violet-500" /> answered</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded ring-2 ring-amber-400" /> flagged</span>
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1.5">
              {questions.map((_, i) => {
                const answered = answers[i] != null;
                const flagged = flags.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { goTo(i); setShowMap(false); }}
                    className={`aspect-square rounded-md text-[11px] font-bold transition ${
                      answered
                        ? 'bg-violet-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    } ${flagged ? 'ring-2 ring-amber-400' : ''} ${i === current ? 'outline outline-2 outline-slate-800 dark:outline-white' : ''}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="sticky bottom-0 -mx-6 md:-mx-10 -mb-6 md:-mb-10 px-4 md:px-10 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 mt-auto z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => goTo(current - 1)}
          disabled={current === 0}
          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-white dark:hover:bg-slate-800 transition"
          aria-label="Previous question"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setShowMap((v) => !v)}
          className={`flex items-center gap-2 px-3 py-3 rounded-xl border text-sm font-bold transition ${
            showMap
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <Grid3x3 className="w-4 h-4" />
          <span className="hidden sm:inline">Map</span>
        </button>
        <button
          type="button"
          onClick={() => goTo(current + 1)}
          disabled={current === total - 1}
          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-white dark:hover:bg-slate-800 transition"
          aria-label="Next question"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onExit}
          className="ml-auto px-3 py-3 rounded-xl text-sm font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
          title="Leave for now — the timer keeps running"
        >
          Leave
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 px-5 rounded-xl transition shadow-sm"
        >
          <Send className="w-4 h-4" /> Submit
        </button>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm" onClick={() => setConfirming(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="w-full sm:max-w-sm bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-black text-lg text-slate-800 dark:text-white">Submit mock exam?</h3>
              <button type="button" onClick={() => setConfirming(false)} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="text-sm text-slate-600 dark:text-slate-300 space-y-1 mb-5">
              <li><b>{answeredCount}</b> of {total} answered</li>
              {unanswered > 0 && <li className="text-red-600 dark:text-red-400 font-semibold">{unanswered} unanswered (counted as wrong)</li>}
              {flags.length > 0 && <li className="text-amber-600 dark:text-amber-400 font-semibold">{flags.length} flagged for review</li>}
              <li>{formatDuration(remainingSec)} left on the clock</li>
            </ul>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setConfirming(false)} className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                Keep going
              </button>
              <button type="button" onClick={() => submit(false)} className="px-5 py-2.5 rounded-xl font-bold text-sm bg-violet-600 hover:bg-violet-700 text-white">
                Submit now
              </button>
            </div>
          </div>
        </div>
      )}

      {reportOpen && <ReportDialog question={q} onClose={() => setReportOpen(false)} />}
    </div>
  );
}
