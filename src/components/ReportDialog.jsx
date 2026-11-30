import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, X, CheckCircle } from 'lucide-react';
import { submitReport } from '../lib/questions';

const REPORT_REASONS = [
  { value: 'typo', label: 'Typo or unclear wording' },
  { value: 'wrong_answer', label: 'Wrong answer key' },
  { value: 'bad_choices', label: 'Problem with the choices', hint: 'duplicate, missing, or none is correct' },
  { value: 'missing_info', label: 'Missing given values or figure' },
  { value: 'duplicate', label: 'Duplicate question' },
  { value: 'bad_explanation', label: 'Explanation is wrong or unclear', needsExplanation: true },
  { value: 'other', label: 'Other' },
];

// Small pop-up that asks what is wrong with a question before reporting it.
// Calls onClose(true) after a successful report, onClose(false) when cancelled.
export default function ReportDialog({ question, onClose: onCloseProp }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | sent | error
  const [errorMsg, setErrorMsg] = useState('');
  const firstOptionRef = useRef(null);

  // Keep a stable close function so parent re-renders don't reset our timers.
  const onCloseRef = useRef(onCloseProp);
  useEffect(() => {
    onCloseRef.current = onCloseProp;
  });
  const [onClose] = useState(() => (reported) => onCloseRef.current(reported));

  useEffect(() => {
    firstOptionRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      // Keep quiz/flashcard shortcuts (Space, 1-4, arrows) from firing underneath.
      e.stopPropagation();
      if (e.key === 'Escape' && status !== 'sending') onClose(status === 'sent');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, status]);

  useEffect(() => {
    if (status !== 'sent') return;
    const t = setTimeout(() => onClose(true), 1200);
    return () => clearTimeout(t);
  }, [status, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason || status === 'sending') return;
    setStatus('sending');
    try {
      await submitReport(question, reason, note);
      setStatus('sent');
    } catch (err) {
      setErrorMsg(err?.message || 'Something went wrong.');
      setStatus('error');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        e.stopPropagation();
        if (status !== 'sending') onClose(status === 'sent');
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {status === 'sent' ? (
          <div className="py-6 text-center">
            <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
            <div className="font-bold text-slate-800 dark:text-white">Thanks! Report sent.</div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="flex items-center justify-between mb-4">
              <h3 id="report-title" className="font-black text-lg text-slate-800 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-500" /> What's wrong?
              </h3>
              <button
                type="button"
                onClick={() => onClose(false)}
                disabled={status === 'sending'}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2" role="radiogroup">
              {REPORT_REASONS.filter(
                (r) => !r.needsExplanation || question?.explanation || question?.choices?.some((c) => c.note)
              ).map((r, i) => (
                <label
                  key={r.value}
                  className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition text-sm ${
                    reason === r.value
                      ? 'border-red-400 bg-red-50 dark:bg-red-900/20 dark:border-red-500/60'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <input
                    ref={i === 0 ? firstOptionRef : undefined}
                    type="radio"
                    name="report-reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="mt-0.5 accent-red-500"
                  />
                  <span>
                    <span className="font-bold text-slate-700 dark:text-slate-200">{r.label}</span>
                    {r.hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.hint}</span>}
                  </span>
                </label>
              ))}
            </div>

            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder={reason === 'wrong_answer' ? 'What should the answer be? (optional)' : 'Add details (optional)'}
              className="mt-3 w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-red-400 resize-none"
            />

            {status === 'error' && (
              <p className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">Couldn't send the report: {errorMsg}</p>
            )}

            <div className="mt-4 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => onClose(false)}
                disabled={status === 'sending'}
                className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!reason || status === 'sending'}
                className="px-5 py-2.5 rounded-xl font-bold text-sm bg-red-600 hover:bg-red-700 text-white transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {status === 'sending' && <Loader2 className="w-4 h-4 animate-spin" />}
                {status === 'error' ? 'Try again' : 'Send report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
