import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Clock, Flag, Flame, HelpCircle, SkipForward, X, XCircle, Zap } from 'lucide-react';
import { saveBookmark } from '../lib/questions';
import { sfx } from '../lib/fx';
import { XP_PER_ANSWER, XP_PER_CORRECT } from '../lib/gamify';
import ReportSheet from './ReportSheet';
import { Btn, Explanation, Sheet, cx, useToast } from './ui';

const TIME_PER_QUESTION_SEC = 180;
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const COMBO_TOASTS = { 3: 'Hat-trick!', 5: 'On fire!', 10: 'Unstoppable!', 15: 'Legendary!', 20: 'Board-ready!' };

export default function Quiz({ questions: initial, mode, onComplete, onQuit }) {
  const toast = useToast();
  const [list, setList] = useState(initial);
  const [index, setIndex] = useState(0);
  const [endTime, setEndTime] = useState(null);
  const [timeLeft, setTimeLeft] = useState(TIME_PER_QUESTION_SEC);
  const [results, setResults] = useState([]);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [picked, setPicked] = useState(null);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [xpPop, setXpPop] = useState(0);
  const [bookmarked, setBookmarked] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pausedMs = useRef(null);
  const total = initial.length;
  const q = list[index];
  const paused = reportOpen || quitOpen;

  useEffect(() => {
    setEndTime(Date.now() + TIME_PER_QUESTION_SEC * 1000);
    setTimeLeft(TIME_PER_QUESTION_SEC);
    setAnswered(false);
    setPicked(null);
    setBookmarked(false);
    setReported(false);
  }, [index]);

  useEffect(() => {
    if (answered || !endTime || submitting || paused) return;
    const tick = () => {
      const remaining = Math.max(0, Math.round((endTime - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) answer(null, true);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endTime, answered, submitting, paused]);

  // choice = { key, text } | null (timeout / "I don't know")
  const answer = (choice, isTimeout = false, isDontKnow = false) => {
    if (answered || submitting || paused) return;
    setAnswered(true);
    setPicked(choice ? choice.key : null);
    const remainingSec = endTime ? Math.max(0, (endTime - Date.now()) / 1000) : 0;
    const timeSpent = Math.min(TIME_PER_QUESTION_SEC, Math.max(0, Math.round(TIME_PER_QUESTION_SEC - remainingSec)));
    const isCorrect = !isTimeout && !isDontKnow && !!choice && choice.key === q.correct_key;

    if (isCorrect) {
      const c = combo + 1;
      setCombo(c);
      setBestCombo((b) => Math.max(b, c));
      setScore((s) => s + 1);
      setXpPop(XP_PER_ANSWER + XP_PER_CORRECT);
      if (COMBO_TOASTS[c]) {
        sfx('combo');
        toast(`${COMBO_TOASTS[c]} ${c} in a row`, { tone: 'brand', icon: <Flame className="w-4 h-4" /> });
      } else sfx('correct');
    } else {
      setCombo(0);
      setXpPop(XP_PER_ANSWER);
      sfx('wrong');
    }
    setResults((p) => [
      ...p,
      {
        question: q,
        userKey: choice ? choice.key : null,
        userAnswer: isDontKnow ? "I didn't know the answer" : choice ? choice.text : null,
        isCorrect,
        isTimeout,
        timeSpent,
        skipped: false,
      },
    ]);
  };

  const skip = () => {
    if (answered || submitting || paused) return;
    sfx('tap');
    setList((p) => [...p, q]);
    setIndex((i) => i + 1);
  };

  const next = () => {
    if (submitting || paused) return;
    sfx('tap');
    if (index + 1 < list.length) setIndex((i) => i + 1);
    else finish();
  };

  const finish = () => {
    if (submitting) return;
    setSubmitting(true);
    onComplete(results, score, bestCombo);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (submitting || paused) return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (answered) next();
        else if (e.code === 'Space') skip();
        return;
      }
      if (!answered) {
        const i = ['1', '2', '3', '4'].indexOf(e.key);
        if (i !== -1 && q.choices[i]) answer(q.choices[i]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const bookmark = async () => {
    if (bookmarked) return;
    setBookmarked(true);
    try {
      await saveBookmark(q);
      toast('Saved for later', { icon: <Bookmark className="w-4 h-4" /> });
    } catch (e) {
      setBookmarked(false);
      toast("Couldn't save: " + (e?.message || 'try again'), { tone: 'bad' });
    }
  };

  const openReport = () => {
    if (reported) return;
    pausedMs.current = endTime ? Math.max(0, endTime - Date.now()) : null;
    setReportOpen(true);
  };
  const closeReport = (done) => {
    setReportOpen(false);
    if (done) {
      setReported(true);
      toast('Report sent. Thank you!', { tone: 'good' });
    }
    if (!answered && pausedMs.current != null) setEndTime(Date.now() + pausedMs.current);
    pausedMs.current = null;
  };

  const openQuit = () => {
    pausedMs.current = endTime ? Math.max(0, endTime - Date.now()) : null;
    setQuitOpen(true);
  };
  const closeQuit = () => {
    setQuitOpen(false);
    if (!answered && pausedMs.current != null) setEndTime(Date.now() + pausedMs.current);
    pausedMs.current = null;
  };

  const correct = answered && picked === q.correct_key;
  const timerTone = timeLeft > 60 ? 'text-muted' : timeLeft > 30 ? 'text-fire' : 'text-bad';
  const accent = mode === 'due' ? 'var(--bad)' : 'var(--brand)';

  return (
    <div className="fixed inset-0 z-40 bg-bg flex flex-col anim-fade">
      {/* header */}
      <div className="shrink-0 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2 max-w-2xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <button type="button" onClick={openQuit} className="p-2 -ml-2 rounded-xl text-muted hover:text-ink hover:bg-soft" aria-label="Quit">
            <X className="w-6 h-6" />
          </button>
          <div className="flex-1 h-3.5 rounded-full bg-soft overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(results.length / total) * 100}%`, background: accent }} />
          </div>
          <div className={cx('flex items-center gap-1 font-black num text-sm w-14 justify-end', timerTone)}>
            <Clock className="w-4 h-4" />
            {fmt(timeLeft)}
          </div>
        </div>
        <div className="flex items-center justify-between mt-2 text-xs font-bold text-muted">
          <span>
            {Math.min(results.length + (answered ? 0 : 1), total)} / {total} · {q.subject}
            {mode === 'due' && <span className="ml-2 px-1.5 py-0.5 rounded-md bg-bad-soft text-bad">SMART REVIEW</span>}
          </span>
          <span
            key={combo}
            className={cx('flex items-center gap-1 px-2.5 py-1 rounded-full font-black transition-colors', combo >= 2 ? 'bg-fire-soft text-fire anim-pop' : 'opacity-0')}
          >
            <Flame className="w-3.5 h-3.5 anim-flame" /> {combo}
          </span>
        </div>
      </div>

      {/* question */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-8">
          <div key={index} className="anim-rise">
            <div className="flex items-start justify-between gap-3 mb-4">
              <h2 className="text-[19px] sm:text-xl font-extrabold leading-snug whitespace-pre-line flex-1">{q.question_text}</h2>
              <div className="flex gap-0.5 shrink-0 -mr-1.5">
                <button type="button" onClick={openReport} disabled={reported} className={cx('p-2 rounded-xl transition', reported ? 'text-bad bg-bad-soft' : 'text-muted hover:text-bad hover:bg-soft')} title="Report a problem">
                  <Flag className="w-[18px] h-[18px]" />
                </button>
                <button type="button" onClick={bookmark} disabled={bookmarked} className={cx('p-2 rounded-xl transition', bookmarked ? 'text-brand bg-brand-soft' : 'text-muted hover:text-brand hover:bg-soft')} title="Save for later">
                  <Bookmark className={cx('w-[18px] h-[18px]', bookmarked && 'fill-current')} />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {q.choices.map((c, i) => {
                const isPick = picked === c.key;
                const isRight = c.key === q.correct_key;
                let tone = 'bg-card border-line hover:border-brand/60 active:scale-[.99]';
                if (answered) {
                  if (isRight) tone = 'bg-good-soft border-good';
                  else if (isPick) tone = 'bg-bad-soft border-bad anim-shake';
                  else tone = c.note ? 'bg-card border-line' : 'bg-card border-line opacity-50';
                }
                return (
                  <button
                    key={c.key}
                    type="button"
                    disabled={answered || submitting}
                    onClick={() => answer(c)}
                    className={cx('w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-start gap-3', tone)}
                  >
                    <span
                      className={cx(
                        'w-8 h-8 rounded-xl flex items-center justify-center text-sm font-black shrink-0 border-2',
                        answered && isRight ? 'bg-good border-good text-white' : answered && isPick ? 'bg-bad border-bad text-white' : 'border-line text-muted'
                      )}
                    >
                      {answered && isRight ? <Check className="w-4 h-4" strokeWidth={3} /> : answered && isPick ? <XCircle className="w-4 h-4" /> : String.fromCharCode(65 + i)}
                    </span>
                    <span className="flex-1 pt-1">
                      <span className={cx('block text-[15px] leading-snug', answered && (isRight || isPick) ? 'font-bold' : 'font-semibold')}>{c.text}</span>
                      {answered && c.note && (
                        <span className={cx('block mt-1.5 text-[13px] font-normal leading-snug', isRight ? 'text-good-deep dark:text-good' : 'text-muted')}>{c.note}</span>
                      )}
                    </span>
                    <kbd className="hidden md:block text-[10px] font-mono text-muted border border-line rounded px-1.5 mt-1.5">{i + 1}</kbd>
                  </button>
                );
              })}
            </div>

            {!answered && (
              <div className="flex justify-between mt-4">
                <button type="button" onClick={() => answer(null, false, true)} className="flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink px-3 py-2 rounded-xl hover:bg-soft">
                  <HelpCircle className="w-4 h-4" /> I don't know
                </button>
                <button type="button" onClick={skip} className="flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink px-3 py-2 rounded-xl hover:bg-soft">
                  Skip <SkipForward className="w-4 h-4" /> <kbd className="hidden md:inline text-[10px] font-mono border border-line rounded px-1.5">Space</kbd>
                </button>
              </div>
            )}

            {answered && <Explanation text={q.explanation} source={q.explanation_source} className="mt-4 anim-rise" />}
          </div>
        </div>
      </div>

      {/* feedback bar */}
      <div
        className={cx(
          'shrink-0 border-t-2 transition-colors pb-safe',
          !answered ? 'border-line bg-bg' : correct ? 'border-good/30 bg-good-soft' : 'border-bad/30 bg-bad-soft'
        )}
      >
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3 min-h-[76px]">
          {answered ? (
            <>
              <div className="flex-1 min-w-0 anim-pop">
                <div className={cx('font-black text-lg flex items-center gap-2', correct ? 'text-good-deep dark:text-good' : 'text-bad-deep dark:text-bad')}>
                  {correct ? 'Correct!' : picked ? 'Not quite' : "Let's learn this one"}
                  <span className="relative text-xs font-black px-2 py-0.5 rounded-full bg-gold-soft text-gold flex items-center gap-0.5">
                    <Zap className="w-3 h-3 fill-current" /> +{xpPop}
                  </span>
                </div>
                {!correct && <div className="text-sm font-semibold truncate">Answer: {q.correct_text}</div>}
              </div>
              <Btn variant={correct ? 'good' : 'danger'} size="lg" onClick={next} disabled={submitting} className="min-w-32">
                {results.length >= total ? 'Finish' : 'Continue'}
              </Btn>
            </>
          ) : (
            <div className="flex-1 text-center text-sm font-semibold text-muted py-2">Pick an answer</div>
          )}
        </div>
      </div>

      {reportOpen && <ReportSheet question={q} onClose={closeReport} />}
      <Sheet
        open={quitOpen}
        onClose={closeQuit}
        title={results.length ? 'Wrap up this session?' : 'Leave this session?'}
        footer={
          <div className="flex flex-col gap-2">
            {results.length > 0 && (
              <Btn onClick={() => { setQuitOpen(false); finish(); }}>Finish now &amp; save {results.length} {results.length === 1 ? 'answer' : 'answers'}</Btn>
            )}
            <Btn variant="soft" onClick={closeQuit}>Keep going</Btn>
            <Btn variant="ghost" onClick={onQuit}>{results.length ? 'Discard & leave' : 'Leave'}</Btn>
          </div>
        }
      >
        <p className="text-sm text-muted">
          {results.length
            ? `You've answered ${results.length} of ${total}. Finish now to save your progress and XP.`
            : 'Nothing has been answered yet, so nothing will be lost.'}
        </p>
      </Sheet>
    </div>
  );
}
