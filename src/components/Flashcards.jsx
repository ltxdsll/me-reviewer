import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Eye, Flag, RotateCcw, Sparkles, X } from 'lucide-react';
import { saveBookmark, shuffle } from '../lib/questions';
import { supabase } from '../lib/supabaseClient';
import { sfx, confetti } from '../lib/fx';
import ReportSheet from './ReportSheet';
import { Btn, Explanation, cx, useToast } from './ui';

const mk = (q, i) => ({ ...q, _uid: `${q.id || i}-${Math.random()}`, _repeats: 0 });

export default function Flashcards({ questions: initial, onExit }) {
  const toast = useToast();
  const [deck, setDeck] = useState(() => initial.map(mk));
  const [revealed, setRevealed] = useState(false);
  const [cleared, setCleared] = useState(0);
  const [repeats, setRepeats] = useState(0);
  const [bookmarked, setBookmarked] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [pace, setPace] = useState(0); // 0 manual, 5, 10 seconds
  const [autoPct, setAutoPct] = useState(0);
  const revealedAt = useRef(0);
  const graded = useRef(new Set());

  const card = deck[0];
  const finished = deck.length === 0;

  // Each card's first manual answer updates its spaced-repetition schedule.
  const grade = (c, quality) => {
    if (!c?.id || graded.current.has(c.id)) return;
    graded.current.add(c.id);
    supabase.rpc('record_flashcard_review', { p_question_id: c.id, p_quality: quality }).then(({ error }) => {
      if (error) console.error('Could not update review schedule:', error);
    });
  };

  useEffect(() => {
    setRevealed(false);
    setBookmarked(false);
    setReported(false);
    setAutoPct(0);
  }, [card?._uid]);

  useEffect(() => {
    if (finished) {
      confetti(60);
      sfx('win');
    }
  }, [finished]);

  const reveal = () => {
    if (revealed || finished) return;
    revealedAt.current = Date.now();
    sfx('tap');
    setRevealed(true);
    setAutoPct(0);
  };

  const again = () => {
    if (!revealed || finished || Date.now() - revealedAt.current < 250) return;
    grade(card, 2);
    sfx('wrong');
    setRepeats((n) => n + 1);
    setDeck((d) => {
      const [first, ...rest] = d;
      const copy = { ...first, _uid: `${first.id || 'c'}-${Date.now()}-${Math.random()}`, _repeats: first._repeats + 1 };
      const at = Math.min(3, rest.length);
      return [...rest.slice(0, at), copy, ...rest.slice(at)];
    });
  };

  const gotIt = () => {
    if (!revealed || finished || Date.now() - revealedAt.current < 250) return;
    grade(card, 4);
    sfx('correct');
    setCleared((n) => n + 1);
    setDeck((d) => d.slice(1));
  };

  const restart = () => {
    setDeck(shuffle(initial).map(mk));
    setCleared(0);
    setRepeats(0);
    setRevealed(false);
  };

  // Auto-flash pace
  useEffect(() => {
    if (!pace || finished || reportOpen) {
      setAutoPct(0);
      return;
    }
    const t0 = Date.now();
    const id = setInterval(() => {
      const el = Date.now() - t0;
      setAutoPct(Math.min(100, (el / (pace * 1000)) * 100));
      if (el >= pace * 1000) {
        clearInterval(id);
        if (!revealed) {
          revealedAt.current = 0;
          setRevealed(true);
          setAutoPct(0);
        } else {
          setCleared((n) => n + 1);
          setDeck((d) => d.slice(1));
        }
      }
    }, 50);
    return () => clearInterval(id);
  }, [pace, revealed, card?._uid, finished, reportOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (finished || reportOpen) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (revealed) gotIt();
        else reveal();
      } else if (revealed && (e.key === '1' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        again();
      } else if (revealed && (e.key === '2' || e.key === 'ArrowRight' || e.key === 'Enter')) {
        e.preventDefault();
        gotIt();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const bookmark = async () => {
    if (bookmarked || !card) return;
    setBookmarked(true);
    try {
      await saveBookmark(card);
      toast('Saved for later');
    } catch (e) {
      setBookmarked(false);
      toast("Couldn't save: " + (e?.message || 'try again'), { tone: 'bad' });
    }
  };

  if (finished) {
    return (
      <div className="screen fixed inset-0 z-40 bg-bg flex items-center justify-center p-5 anim-fade">
        <div className="w-full max-w-sm text-center anim-pop">
          <div className="w-20 h-20 rounded-3xl bg-good-soft text-good flex items-center justify-center mx-auto mb-5">
            <Sparkles className="w-10 h-10" />
          </div>
          <h2 className="text-3xl font-black tracking-tight">Deck cleared!</h2>
          <p className="text-sm text-muted mt-2">Your review schedule was updated. Flashcards don't affect stats or XP.</p>
          <div className="grid grid-cols-2 gap-3 my-7">
            <div className="p-4 rounded-2xl bg-card border border-line">
              <div className="text-3xl font-black text-good num">{cleared}</div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted mt-1">Cleared</div>
            </div>
            <div className="p-4 rounded-2xl bg-card border border-line">
              <div className="text-3xl font-black text-fire num">{repeats}</div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted mt-1">Repeats</div>
            </div>
          </div>
          <div className="flex flex-col gap-2.5">
            <Btn size="lg" onClick={restart}><RotateCcw className="w-4 h-4" /> Shuffle &amp; go again</Btn>
            <Btn variant="soft" size="lg" onClick={onExit}>Done</Btn>
          </div>
        </div>
      </div>
    );
  }

  const others = card.choices?.filter((c) => c.note && c.key !== card.correct_key) || [];

  return (
    <div className="screen fixed inset-0 z-40 bg-bg flex flex-col anim-fade">
      <div className="shrink-0 px-4 pt-[max(calc(var(--safe-t)+4px),12px)] pb-2 max-w-2xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onExit} className="p-2 -ml-2 rounded-xl text-muted hover:text-ink hover:bg-soft" aria-label="Exit">
            <X className="w-6 h-6" />
          </button>
          <div className="flex-1 h-3.5 rounded-full bg-soft overflow-hidden">
            <div className="h-full rounded-full bg-good transition-all duration-500" style={{ width: `${(cleared / initial.length) * 100}%` }} />
          </div>
          <div className="flex bg-soft rounded-xl p-0.5 text-xs font-extrabold">
            {[['Manual', 0], ['5s', 5], ['10s', 10]].map(([l, v]) => (
              <button key={v} type="button" onClick={() => setPace(v)} className={cx('px-2.5 py-1.5 rounded-lg transition', pace === v ? 'bg-card shadow-sm text-ink' : 'text-muted')}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between mt-2 text-xs font-bold text-muted">
          <span>{deck.length} left · {card.subject}</span>
          {card._repeats > 0 && <span className="px-2 py-0.5 rounded-md bg-fire-soft text-fire">Re-queued</span>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-8 space-y-4">
          <div
            key={card._uid}
            onClick={reveal}
            className={cx('relative overflow-hidden bg-card border-2 border-line rounded-3xl p-6 sm:p-8 anim-rise', !revealed && 'cursor-pointer hover:border-brand/60')}
          >
            {pace > 0 && (
              <div className="absolute top-0 left-0 right-0 h-1 bg-soft">
                <div className={cx('h-full', revealed ? 'bg-good' : 'bg-brand')} style={{ width: `${autoPct}%` }} />
              </div>
            )}
            <div className="flex justify-end gap-0.5 -mt-2 -mr-2 mb-1">
              <button type="button" disabled={reported} onClick={(e) => { e.stopPropagation(); setReportOpen(true); }} className={cx('p-2 rounded-xl', reported ? 'text-bad bg-bad-soft' : 'text-muted hover:text-bad hover:bg-soft')} title="Report a problem">
                <Flag className="w-[18px] h-[18px]" />
              </button>
              <button type="button" disabled={bookmarked} onClick={(e) => { e.stopPropagation(); bookmark(); }} className={cx('p-2 rounded-xl', bookmarked ? 'text-brand bg-brand-soft' : 'text-muted hover:text-brand hover:bg-soft')} title="Save for later">
                <Bookmark className={cx('w-[18px] h-[18px]', bookmarked && 'fill-current')} />
              </button>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold leading-snug whitespace-pre-line">{card.question_text}</h2>
            {!revealed && <p className="mt-5 text-xs font-bold uppercase tracking-wider text-muted">Tap to reveal</p>}
          </div>

          {revealed && (
            <div className="space-y-4 anim-pop">
              <div className="p-5 sm:p-6 rounded-3xl bg-good-soft border-2 border-good/40">
                <div className="text-[11px] font-black uppercase tracking-wider text-good-deep dark:text-good mb-1.5 flex items-center gap-1.5">
                  <Check className="w-4 h-4" strokeWidth={3} /> Answer
                </div>
                <div className="text-lg sm:text-xl font-black leading-snug whitespace-pre-line">{card.correct_text}</div>
              </div>
              <Explanation text={card.explanation} source={card.explanation_source} />
              {others.length > 0 && (
                <div className="p-4 rounded-2xl bg-card border border-line">
                  <div className="text-[11px] font-black uppercase tracking-wider text-muted mb-2">Why not the others</div>
                  <ul className="space-y-2">
                    {others.map((c) => (
                      <li key={c.key} className="text-sm">
                        <span className="font-bold line-through decoration-bad/70">{c.text}</span>
                        <span className="text-muted"> — {c.note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-line bg-bg pb-safe">
        <div className="max-w-2xl mx-auto px-4 py-3">
          {!revealed ? (
            <Btn size="lg" className="w-full" onClick={reveal}>
              <Eye className="w-5 h-5" /> Reveal answer <kbd className="hidden md:inline text-[10px] font-mono border border-white/40 rounded px-1.5">Space</kbd>
            </Btn>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Btn variant="soft" size="lg" onClick={again}><RotateCcw className="w-4 h-4" /> Again <kbd className="hidden md:inline text-[10px] font-mono border border-line rounded px-1.5">1</kbd></Btn>
              <Btn variant="good" size="lg" onClick={gotIt}><Check className="w-5 h-5" strokeWidth={3} /> Got it <kbd className="hidden md:inline text-[10px] font-mono border border-white/40 rounded px-1.5">2</kbd></Btn>
            </div>
          )}
        </div>
      </div>

      {reportOpen && (
        <ReportSheet
          question={card}
          onClose={(d) => {
            setReportOpen(false);
            if (d) {
              setReported(true);
              toast('Report sent. Thank you!', { tone: 'good' });
            }
          }}
        />
      )}
    </div>
  );
}
