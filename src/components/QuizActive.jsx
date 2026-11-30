import React, { useState, useEffect, useRef } from 'react';
import { saveBookmark } from '../lib/questions';
import ReportDialog from './ReportDialog';
import Explanation from './Explanation';
import {
  Clock,
  CheckCircle,
  XCircle,
  SkipForward,
  Bookmark,
  AlertTriangle,
  HelpCircle,
  Loader2
} from 'lucide-react';

const TIME_PER_QUESTION_SEC = 180;

const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export default function QuizActive({ questions: initialQuestions, onComplete }) {
  const [questionsList, setQuestionsList] = useState(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [endTime, setEndTime] = useState(null);
  const [timeLeft, setTimeLeft] = useState(TIME_PER_QUESTION_SEC);
  const [results, setResults] = useState([]);
  const [score, setScore] = useState(0);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);

  const [isBookmarked, setIsBookmarked] = useState(false);
  const [isReported, setIsReported] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pausedRemainingMsRef = useRef(null);

  const currentQ = questionsList[currentIndex];

  useEffect(() => {
    setEndTime(Date.now() + TIME_PER_QUESTION_SEC * 1000);
    setTimeLeft(TIME_PER_QUESTION_SEC);
    setHasAnswered(false);
    setSelectedKey(null);
    setIsBookmarked(false);
    setIsReported(false);
  }, [currentIndex]);

  useEffect(() => {
    if (hasAnswered || !endTime || isSubmitting || isReportOpen) return;

    const updateTimer = () => {
      const now = Date.now();
      const remaining = Math.max(0, Math.round((endTime - now) / 1000));
      setTimeLeft(remaining);

      if (remaining <= 0) {
        handleAnswer(null, true);
      }
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);
    return () => clearInterval(timerId);
  }, [endTime, hasAnswered, isSubmitting, isReportOpen]);

  // `choice` is { key: 'A'..'D', text } or null (timeout / "I don't know").
  const handleAnswer = (choice, isTimeout = false, isDontKnow = false) => {
    if (hasAnswered || isSubmitting || isReportOpen) return;
    setHasAnswered(true);
    setSelectedKey(choice ? choice.key : null);

    // Measured from the clock, not from React state, so timeouts record the full time.
    const remainingSec = endTime ? Math.max(0, (endTime - Date.now()) / 1000) : 0;
    const timeSpent = Math.min(TIME_PER_QUESTION_SEC, Math.max(0, Math.round(TIME_PER_QUESTION_SEC - remainingSec)));
    const isCorrect = !isTimeout && !isDontKnow && !!choice && choice.key === currentQ.correct_key;

    if (isCorrect) setScore((prev) => prev + 1);
    setResults((prev) => [
      ...prev,
      {
        question: currentQ,
        userKey: choice ? choice.key : null,
        userAnswer: isDontKnow ? "I didn't know the answer" : choice ? choice.text : null,
        isCorrect,
        isTimeout,
        timeSpent,
        skipped: false
      }
    ]);
  };

  const handleSkip = () => {
    if (hasAnswered || isSubmitting || isReportOpen) return;
    setQuestionsList((prev) => [...prev, currentQ]);
    setCurrentIndex((prev) => prev + 1);
  };

  const nextQuestion = () => {
    if (isSubmitting || isReportOpen) return;

    if (currentIndex + 1 < questionsList.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsSubmitting(true);
      onComplete(results, score);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isSubmitting || isReportOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!hasAnswered) handleSkip();
        else nextQuestion();
        return;
      }

      if (!hasAnswered) {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx !== -1 && currentQ.choices[idx]) handleAnswer(currentQ.choices[idx]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasAnswered, currentQ, currentIndex, questionsList, results, score, isSubmitting, isReportOpen, endTime]);

  const handleBookmark = async () => {
    if (isBookmarked || isSubmitting) return;
    setIsBookmarked(true);
    try {
      await saveBookmark(currentQ);
    } catch (err) {
      setIsBookmarked(false);
      alert("Couldn't save this question: " + (err?.message || 'please try again.'));
    }
  };

  // Opening the report pop-up pauses the countdown; closing it resumes where it left off.
  const openReport = () => {
    if (isReported || isSubmitting) return;
    pausedRemainingMsRef.current = endTime ? Math.max(0, endTime - Date.now()) : null;
    setIsReportOpen(true);
  };

  const closeReport = (reported) => {
    setIsReportOpen(false);
    if (reported) setIsReported(true);
    if (!hasAnswered && pausedRemainingMsRef.current != null) {
      setEndTime(Date.now() + pausedRemainingMsRef.current);
    }
    pausedRemainingMsRef.current = null;
  };

  const progressPercent = (results.length / initialQuestions.length) * 100;
  const timerColor =
    timeLeft > 60
      ? 'text-emerald-600 dark:text-emerald-400'
      : timeLeft > 30
      ? 'text-amber-500'
      : 'text-red-500';

  return (
    <div className="max-w-3xl mx-auto w-full flex flex-col h-full animate-in slide-in-from-right-8 duration-300">
      {/* Progress Bar */}
      <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mb-6 shrink-0">
        <div
          className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Top Header Bar: Item Progress + Subject on Left, Timer on Right */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 mb-6 shrink-0">
        <div className="flex items-center space-x-2.5">
          <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-md font-bold text-sm">
            Item {Math.min(results.length + (hasAnswered ? 0 : 1), initialQuestions.length)} / {initialQuestions.length}
          </span>
          <span className="font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-3 py-1 rounded-md text-sm">
            {currentQ.subject || currentQ.topic}
          </span>
        </div>

        <div className={`flex items-center space-x-2 font-mono text-xl font-bold ${timerColor}`}>
          <Clock className="w-5 h-5" />
          <span>{formatTime(timeLeft)}</span>
        </div>
      </div>

      {/* Question Card + Choices */}
      <div className="pb-16 flex-1">
        {/* Question Card with Top-Right Report & Bookmark Controls */}
        <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl border-2 border-slate-200 dark:border-slate-800 shadow-sm mb-6">
          <div className="flex items-center justify-end gap-1.5 -mt-2 -mr-2 mb-2">
            <button
              type="button"
              onClick={openReport}
              disabled={isReported || isSubmitting}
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
              disabled={isBookmarked || isSubmitting}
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
            {currentQ.question_text}
          </h2>
        </div>

        {/* Answer Choices */}
        <div className="space-y-3 mb-8">
          {currentQ.choices.map((choice, idx) => {
            const isSelected = selectedKey === choice.key;
            const isActuallyCorrect = choice.key === currentQ.correct_key;

            let btnStyle =
              'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500 font-medium';

            if (hasAnswered) {
              if (isActuallyCorrect) {
                btnStyle =
                  'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-400 font-bold';
              } else if (isSelected) {
                btnStyle =
                  'border-red-500 bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-400 font-bold';
              } else {
                btnStyle = choice.note
                  ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  : 'border-slate-100 dark:border-slate-800 opacity-50';
              }
            }

            return (
              <button
                key={choice.key}
                type="button"
                disabled={hasAnswered || isSubmitting}
                onClick={() => handleAnswer(choice)}
                className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start ${btnStyle}`}
              >
                <div className="font-bold mr-4 shrink-0 flex items-center gap-2">
                  <span>{String.fromCharCode(65 + idx)}.</span>
                  <kbd className="hidden md:inline-block text-[10px] font-mono border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-400 px-1.5 rounded">
                    {idx + 1}
                  </kbd>
                </div>
                <div className="pt-0.5">
                  <div>{choice.text}</div>
                  {hasAnswered && choice.note && (
                    <div className={`mt-1.5 text-xs md:text-sm font-normal leading-snug ${isActuallyCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-300'}`}>
                      {choice.note}
                    </div>
                  )}
                </div>
                {hasAnswered && isActuallyCorrect && (
                  <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 ml-auto shrink-0" />
                )}
                {hasAnswered && isSelected && !isActuallyCorrect && (
                  <XCircle className="w-5 h-5 text-red-500 ml-auto shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {hasAnswered && <Explanation text={currentQ.explanation} source={currentQ.explanation_source} className="mb-4" />}

        {!hasAnswered && (
          <div className="text-center mt-6">
            <button
              type="button"
              onClick={() => handleAnswer(null, false, true)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition px-4 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <HelpCircle className="w-4 h-4" /> I don't know the answer
            </button>
          </div>
        )}
      </div>

      {/* Sticky Footer */}
      <div className="sticky bottom-0 -mx-6 md:-mx-10 -mb-6 md:-mb-10 px-6 md:px-10 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 mt-auto z-10 flex justify-end shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] dark:shadow-none">
        {!hasAnswered ? (
          <button
            type="button"
            onClick={handleSkip}
            disabled={isSubmitting}
            className="flex items-center space-x-3 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white font-bold px-4 py-2 transition group disabled:opacity-50"
          >
            <span>Skip Question</span>
            <kbd className="hidden md:inline-block text-[10px] font-mono border border-slate-300 dark:border-slate-600 bg-slate-200 dark:bg-slate-800 px-1.5 rounded opacity-60 group-hover:opacity-100 transition">
              Space
            </kbd>
            <SkipForward className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={nextQuestion}
            disabled={isSubmitting}
            className="bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition shadow-sm flex items-center gap-3 disabled:opacity-70"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> Saving...
              </>
            ) : (
              <>
                {results.length === initialQuestions.length ? 'Finish & Review' : 'Next Question'}
                <kbd className="hidden md:inline-block text-[10px] font-mono border border-white/30 bg-white/10 px-1.5 rounded text-white/70">
                  Space
                </kbd>
              </>
            )}
          </button>
        )}
      </div>

      {isReportOpen && <ReportDialog question={currentQ} onClose={closeReport} />}
    </div>
  );
}