import React, { useState, useEffect, useRef } from 'react';
import { saveBookmark, shuffle } from '../lib/questions';
import { supabase } from '../supabaseClient';
import ReportDialog from './ReportDialog';
import Explanation from './Explanation';
import {
  RotateCcw,
  CheckCircle,
  Bookmark,
  AlertTriangle,
  Eye,
  Layers,
  ArrowLeft,
  Timer,
  Sparkles
} from 'lucide-react';

export default function FlashcardMode({ questions: initialQuestions, onExit }) {
  const [deck, setDeck] = useState(() =>
    initialQuestions.map((q, idx) => ({
      ...q,
      _uid: `${q.id || idx}-${Math.random()}`,
      _repeats: 0
    }))
  );
  const [isRevealed, setIsRevealed] = useState(false);
  const [masteredCount, setMasteredCount] = useState(0);
  const [totalRepeats, setTotalRepeats] = useState(0);

  const [isBookmarked, setIsBookmarked] = useState(false);
  const [isReported, setIsReported] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);

  // Optional Auto-Flash Pace: 0 = Manual (default), 5 = 5s, 10 = 10s
  const [autoPace, setAutoPace] = useState(0);
  const [autoProgress, setAutoProgress] = useState(0);

  const revealTimestampRef = useRef(0);

  // Each card's first manual answer updates its spaced-repetition schedule:
  // "Got it" = remembered (4), "Repeat later" = struggled (2).
  const gradedIdsRef = useRef(new Set());
  const gradeCard = (card, quality) => {
    if (!card?.id || gradedIdsRef.current.has(card.id)) return;
    gradedIdsRef.current.add(card.id);
    supabase
      .rpc('record_flashcard_review', { p_question_id: card.id, p_quality: quality })
      .then(({ error }) => {
        if (error) console.error('Could not update review schedule:', error);
      });
  };

  const currentCard = deck[0];
  const isFinished = deck.length === 0;

  useEffect(() => {
    setIsRevealed(false);
    setIsBookmarked(false);
    setIsReported(false);
    setAutoProgress(0);
  }, [currentCard?._uid]);

  const handleReveal = () => {
    if (isRevealed || isFinished) return;
    revealTimestampRef.current = Date.now();
    setIsRevealed(true);
    setAutoProgress(0);
  };

  const handleRepeatLater = () => {
    if (!isRevealed || isFinished) return;
    if (Date.now() - revealTimestampRef.current < 250) return;

    gradeCard(currentCard, 2);
    setTotalRepeats((prev) => prev + 1);
    setDeck((prevDeck) => {
      const [first, ...rest] = prevDeck;
      const updatedCard = {
        ...first,
        _uid: `${first.id || 'card'}-${Date.now()}-${Math.random()}`,
        _repeats: first._repeats + 1
      };
      const insertIndex = Math.min(3, rest.length);
      const nextDeck = [...rest];
      nextDeck.splice(insertIndex, 0, updatedCard);
      return nextDeck;
    });
  };

  const handleGotIt = () => {
    if (!isRevealed || isFinished) return;
    if (Date.now() - revealTimestampRef.current < 250) return;

    gradeCard(currentCard, 4);
    setMasteredCount((prev) => prev + 1);
    setDeck((prevDeck) => prevDeck.slice(1));
  };

  const handleRestartDeck = () => {
    const reshuffled = shuffle(initialQuestions)
      .map((q, idx) => ({ ...q, _uid: `${q.id || idx}-${Math.random()}`, _repeats: 0 }));
    setDeck(reshuffled);
    setMasteredCount(0);
    setTotalRepeats(0);
    setIsRevealed(false);
    setAutoProgress(0);
  };

  // Auto-Flash Pace Timer
  useEffect(() => {
    if (autoPace === 0 || isFinished) {
      setAutoProgress(0);
      return;
    }
    if (isReportOpen) return; // paused while the report pop-up is open

    const durationMs = autoPace * 1000;
    const startTime = Date.now();

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setAutoProgress(pct);

      if (elapsed >= durationMs) {
        clearInterval(interval);
        if (!isRevealed) {
          revealTimestampRef.current = 0;
          setIsRevealed(true);
          setAutoProgress(0);
        } else {
          setMasteredCount((prev) => prev + 1);
          setDeck((prevDeck) => prevDeck.slice(1));
        }
      }
    }, 50);

    return () => clearInterval(interval);
  }, [autoPace, isRevealed, currentCard?._uid, isFinished, isReportOpen]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isFinished || isReportOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!isRevealed) handleReveal();
        else handleGotIt();
        return;
      }

      if (isRevealed) {
        if (e.key === '1' || e.key === 'ArrowLeft') {
          e.preventDefault();
          handleRepeatLater();
        } else if (e.key === '2' || e.key === 'ArrowRight' || e.key === 'Enter') {
          e.preventDefault();
          handleGotIt();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRevealed, isFinished, deck, isReportOpen]);

  // Card Action Handlers (stopPropagation prevents flipping the card when clicked)
  const handleBookmark = async (e) => {
    e.stopPropagation();
    if (isBookmarked || !currentCard) return;
    setIsBookmarked(true);
    try {
      await saveBookmark(currentCard);
    } catch (err) {
      setIsBookmarked(false);
      alert("Couldn't save this question: " + (err?.message || 'please try again.'));
    }
  };

  const handleReport = (e) => {
    e.stopPropagation();
    if (isReported || !currentCard) return;
    setIsReportOpen(true);
  };

  const closeReport = (reported) => {
    setIsReportOpen(false);
    if (reported) setIsReported(true);
  };

  if (isFinished) {
    return (
      <div className="max-w-2xl mx-auto w-full pt-10 pb-12 animate-in zoom-in-95 duration-300 text-center">
        <div className="bg-white dark:bg-slate-900 p-8 md:p-10 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Sparkles className="w-8 h-8" />
          </div>
          <h2 className="text-3xl font-black text-slate-800 dark:text-white mb-2">Deck Completed!</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-8">
            Quick recall session finished. Your review schedule was updated; stats and history were not.
          </p>

          <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto mb-8">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Cards Cleared</div>
              <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{masteredCount}</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Repeats Used</div>
              <div className="text-3xl font-black text-amber-500 mt-1">{totalRepeats}</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={handleRestartDeck}
              className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-2 transition shadow-sm"
            >
              <RotateCcw className="w-4 h-4" /> Shuffle & Restart Deck
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-6 py-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = (masteredCount / initialQuestions.length) * 100;

  return (
    <div className="max-w-3xl mx-auto w-full flex flex-col h-full animate-in slide-in-from-right-8 duration-300">
      {/* Deck Mastery Progress Bar */}
      <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mb-5 shrink-0">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Top Control Header: 2 Lines on Mobile, 1 Inline Row on Desktop */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 mb-6 shrink-0">
        {/* Line 1 (Mobile) / Left Group (Desktop): Back + Remaining Count + Subject */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="Exit Flashcards"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md font-bold text-sm flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            {deck.length} left
          </span>
          <span className="font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-3 py-1 rounded-md text-sm">
            {currentCard.subject}
          </span>
          {currentCard._repeats > 0 && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 ml-auto md:ml-0">
              Re-queued
            </span>
          )}
        </div>

        {/* Line 2 (Mobile: Full-Width 3 Equal Columns) / Right Group (Desktop: Compact Inline) */}
        <div className="w-full md:w-auto grid grid-cols-3 md:flex md:items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl md:rounded-lg text-xs font-bold">
          <Timer className="w-3.5 h-3.5 text-slate-400 mx-1.5 hidden md:inline-block" />
          {[
            { label: 'Manual', val: 0 },
            { label: '5s', val: 5 },
            { label: '10s', val: 10 }
          ].map((mode) => (
            <button
              key={mode.val}
              type="button"
              onClick={() => setAutoPace(mode.val)}
              className={`w-full md:w-auto text-center py-2 md:py-1 md:px-3 rounded-lg md:rounded-md transition ${
                autoPace === mode.val
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Expanding Card Body */}
      <div className="pb-20 flex-1 flex flex-col gap-5">
        {/* Question Card */}
        <div
          onClick={() => !isRevealed && handleReveal()}
          className={`bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl border-2 transition-all shadow-sm relative overflow-hidden ${
            !isRevealed
              ? 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {/* Auto-Flash Pace Countdown Bar */}
          {autoPace > 0 && (
            <div className="absolute top-0 left-0 right-0 h-1 bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full transition-all duration-75 ${
                  isRevealed ? 'bg-emerald-500' : 'bg-blue-500'
                }`}
                style={{ width: `${autoProgress}%` }}
              />
            </div>
          )}

          {/* Top-Right Report & Bookmark Controls */}
          <div className="flex items-center justify-end gap-1.5 -mt-2 -mr-2 mb-2">
            <button
              type="button"
              onClick={handleReport}
              disabled={isReported}
              className={`p-1.5 rounded-lg transition ${
                isReported
                  ? 'text-red-500 bg-red-50 dark:bg-red-900/20'
                  : 'text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Report Erroneous Question"
            >
              <AlertTriangle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleBookmark}
              disabled={isBookmarked}
              className={`p-1.5 rounded-lg transition ${
                isBookmarked
                  ? 'text-blue-600 bg-blue-50 dark:bg-blue-900/20'
                  : 'text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Save for Later"
            >
              <Bookmark className={`w-5 h-5 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>

          <h2 className="text-xl md:text-2xl font-bold text-slate-800 dark:text-white leading-relaxed whitespace-pre-line">
            {currentCard.question_text}
          </h2>
        </div>

        {/* Expanding Answer Card */}
        {isRevealed && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 p-6 md:p-8 rounded-2xl border-2 border-emerald-500/40 shadow-sm animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4" /> Correct Answer
            </div>
            <div className="text-lg md:text-xl font-black text-emerald-900 dark:text-emerald-300 leading-relaxed whitespace-pre-line">
              {currentCard.correct_text}
            </div>
          </div>
        )}
        {isRevealed && <Explanation text={currentCard.explanation} source={currentCard.explanation_source} />}
        {isRevealed && currentCard.choices?.some((c) => c.note && c.key !== currentCard.correct_key) && (
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Why not the others</div>
            <ul className="space-y-2">
              {currentCard.choices
                .filter((c) => c.note && c.key !== currentCard.correct_key)
                .map((c) => (
                  <li key={c.key} className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-bold line-through decoration-red-400/70">{c.text}</span>
                    <span className="text-slate-500 dark:text-slate-400"> — {c.note}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>

      {/* Sticky Bottom Controls */}
      <div className="sticky bottom-0 -mx-6 md:-mx-10 -mb-6 md:-mb-10 px-6 md:px-10 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 mt-auto z-10 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] dark:shadow-none">
        {!isRevealed ? (
          <button
            type="button"
            onClick={handleReveal}
            className="w-full bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold py-3.5 px-8 rounded-xl transition shadow-sm flex items-center justify-center gap-3"
          >
            <Eye className="w-5 h-5" />
            <span>Reveal Answer</span>
            <kbd className="hidden md:inline-block text-[10px] font-mono border border-white/30 bg-white/10 px-1.5 rounded text-white/70">
              Space
            </kbd>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleRepeatLater}
              className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 font-bold py-3.5 px-4 rounded-xl transition flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Repeat Later</span>
              <kbd className="hidden md:inline-block text-[10px] font-mono border border-amber-400/40 px-1.5 rounded opacity-75">
                1
              </kbd>
            </button>
            <button
              type="button"
              onClick={handleGotIt}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl transition shadow-sm flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>Got It</span>
              <kbd className="hidden md:inline-block text-[10px] font-mono border border-white/30 bg-white/10 px-1.5 rounded text-white/80">
                2 / Space
              </kbd>
            </button>
          </div>
        )}
      </div>

      {isReportOpen && <ReportDialog question={currentCard} onClose={closeReport} />}
    </div>
  );
}