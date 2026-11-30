// ==========================================
// RESULTS COMPONENT
// ==========================================

import React from 'react';
import { CheckCircle, XCircle, AlertCircle, CloudOff, Loader2, RefreshCw, Award } from 'lucide-react';
import Explanation from './Explanation';
import { EXAM, EXAM_SUBJECTS, formatDuration } from '../lib/exam';

// Verdict for a single-subject mock exam, using the board's rules:
// a 70% general average with no subject below 50%.
function MockVerdict({ mock, percentage }) {
  const level =
    percentage >= EXAM.passingAverage ? 'pass' : percentage >= EXAM.subjectMinimum ? 'close' : 'low';
  const styles = {
    pass: 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300',
    close: 'bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300',
    low: 'bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-500/30 text-red-800 dark:text-red-300',
  }[level];
  const message = {
    pass: `On passing pace — at or above the ${EXAM.passingAverage}% general average.`,
    close: `Above the ${EXAM.subjectMinimum}% subject minimum, but below the ${EXAM.passingAverage}% average needed to pass.`,
    low: `Below the ${EXAM.subjectMinimum}% minimum for a subject. Focus your reviews here.`,
  }[level];
  return (
    <div className={`max-w-xl mx-auto mt-6 p-4 rounded-xl border text-sm ${styles}`}>
      <div className="flex items-center justify-center gap-2 font-black text-base">
        <Award className="w-5 h-5" /> Mock exam · {EXAM_SUBJECTS[mock.subject]?.name || mock.subject}
      </div>
      <p className="mt-1">{message}</p>
      <p className="mt-1 opacity-80">
        Time used: {formatDuration(mock.timeUsedSec)}
        {mock.timedOut ? ' (time ran out)' : ''}
        {mock.unanswered > 0 ? ` · ${mock.unanswered} unanswered` : ''}
      </p>
    </div>
  );
}

function SaveBanner({ status, onRetry }) {
  if (status === 'saving') {
    return (
      <div className="flex items-center justify-center gap-2 text-sm font-bold text-slate-500 dark:text-slate-400 mt-6">
        <Loader2 className="w-4 h-4 animate-spin" /> Saving your results…
      </div>
    );
  }
  if (status === 'saved') {
    return (
      <div className="flex items-center justify-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-6">
        <CheckCircle className="w-4 h-4" /> Results saved to your history and stats
      </div>
    );
  }
  if (status === 'pending') {
    return (
      <div className="max-w-md mx-auto mt-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-sm">
        <div className="flex items-center justify-center gap-2 font-bold">
          <CloudOff className="w-4 h-4" /> Couldn't reach the server
        </div>
        <p className="mt-1 opacity-90">Your results are kept on this device and will upload automatically when you're back online.</p>
        <button onClick={onRetry} className="mt-3 inline-flex items-center gap-2 font-bold px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition">
          <RefreshCw className="w-4 h-4" /> Try again now
        </button>
      </div>
    );
  }
  return null;
}

// The note for the specific wrong choice the user picked, if one was written.
function WhyWrong({ res }) {
  const picked = res.userKey && res.question.choices?.find((c) => c.key === res.userKey);
  if (!picked?.note || picked.key === res.question.correct_key) return null;
  return (
    <div className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-sm text-slate-700 dark:text-slate-200">
      <span className="font-bold text-red-700 dark:text-red-400">Why “{picked.text}” is wrong: </span>
      {picked.note}
    </div>
  );
}

export default function QuizResults({ results, score, saveStatus, onRetrySave, onBack, mock = null }) {
  const percentage = Math.round((score / results.length) * 100);
  const missed = results.filter(r => !r.isCorrect);
  const correct = results.filter(r => r.isCorrect);

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in zoom-in-95 duration-500 pb-10 w-full">
      <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-8 pt-6">
        <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-6">{mock ? 'Mock Exam Submitted' : 'Quiz Completed!'}</h2>
        <div className="flex justify-center gap-4">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm w-40">
            <div className="text-sm text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Final Score</div>
            <div className="text-4xl font-black text-blue-600 dark:text-blue-400 mt-2">{score}/{results.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm w-40">
            <div className="text-sm text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Accuracy</div>
            <div className="text-4xl font-black text-slate-700 dark:text-slate-200 mt-2">{percentage}%</div>
          </div>
        </div>
        {mock && <MockVerdict mock={mock} percentage={percentage} />}
        <SaveBanner status={saveStatus} onRetry={onRetrySave} />
      </div>
      {missed.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-xl font-bold text-red-600 dark:text-red-400 flex items-center gap-2"><AlertCircle className="w-6 h-6"/> Needs Review (Missed)</h3>
          {missed.map((res, i) => (
            <div key={i} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-l-4 border-l-red-500 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-slate-800 dark:text-slate-200 font-bold whitespace-pre-line mb-3">{res.question.question_text}</div>
              <div className="flex flex-col gap-2 text-sm font-medium">
                <div className="flex items-center gap-2 text-red-600 dark:text-red-400"><XCircle className="w-4 h-4"/> <span className="line-through opacity-80">You answered: {res.userAnswer || (mock ? 'No answer' : 'Skipped/Timeout')}</span></div>
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold"><CheckCircle className="w-4 h-4"/> <span>Correct: {res.question.correct_text}</span></div>
              </div>
              <WhyWrong res={res} />
              <Explanation text={res.question.explanation} source={res.question.explanation_source} className="mt-3" />
            </div>
          ))}
        </div>
      )}
      {correct.length > 0 && (
        <div className="space-y-4 mt-8">
          <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2"><CheckCircle className="w-6 h-6"/> Mastered (Correct)</h3>
          {correct.map((res, i) => (
            <div key={i} className="p-5 rounded-xl bg-white dark:bg-slate-900 border-l-4 border-l-emerald-500 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-slate-800 dark:text-slate-200 font-bold whitespace-pre-line mb-3">{res.question.question_text}</div>
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-sm font-bold"><CheckCircle className="w-4 h-4"/> <span>You answered: {res.userAnswer}</span></div>
            </div>
          ))}
        </div>
      )}
      <div className="pt-6 text-center">
        <button onClick={onBack} className="bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold py-4 px-10 rounded-xl shadow-md transition">Return to Dashboard</button>
      </div>
    </div>
  );
}