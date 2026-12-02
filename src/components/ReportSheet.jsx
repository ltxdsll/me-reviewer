import { useState } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { Btn, Sheet, cx } from './ui';
import { submitReport } from '../lib/questions';

const REASONS = [
  { value: 'typo', label: 'Typo or unclear wording' },
  { value: 'wrong_answer', label: 'Wrong answer key' },
  { value: 'bad_choices', label: 'Problem with the choices', hint: 'duplicate, missing, or none is correct' },
  { value: 'missing_info', label: 'Missing given values or figure' },
  { value: 'duplicate', label: 'Duplicate question' },
  { value: 'bad_explanation', label: 'Explanation is wrong or unclear', needsExplanation: true },
  { value: 'other', label: 'Other' },
];

// Calls onClose(true) after a successful report, onClose(false) when cancelled.
export default function ReportSheet({ question, onClose }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | sent | error
  const [err, setErr] = useState('');

  const send = async () => {
    if (!reason || status === 'sending') return;
    setStatus('sending');
    try {
      await submitReport(question, reason, note);
      setStatus('sent');
      setTimeout(() => onClose(true), 1000);
    } catch (e) {
      setErr(e?.message || 'Something went wrong.');
      setStatus('error');
    }
  };

  const reasons = REASONS.filter((r) => !r.needsExplanation || question?.explanation || question?.choices?.some((c) => c.note));

  return (
    <Sheet
      open
      onClose={() => status !== 'sending' && onClose(status === 'sent')}
      title="What's wrong?"
      footer={
        status === 'sent' ? null : (
          <div className="flex gap-2">
            <Btn variant="soft" className="flex-1" onClick={() => onClose(false)} disabled={status === 'sending'}>Cancel</Btn>
            <Btn variant="danger" className="flex-1" onClick={send} disabled={!reason || status === 'sending'}>
              {status === 'sending' && <LoaderCircle className="w-4 h-4 animate-spin" />}
              {status === 'error' ? 'Try again' : 'Send report'}
            </Btn>
          </div>
        )
      }
    >
      {status === 'sent' ? (
        <div className="py-8 text-center anim-pop">
          <CheckCircle2 className="w-12 h-12 text-good mx-auto mb-3" />
          <div className="font-black">Thanks! Report sent.</div>
        </div>
      ) : (
        <>
          <div className="space-y-2" role="radiogroup">
            {reasons.map((r) => (
              <button
                key={r.value}
                type="button"
                role="radio"
                aria-checked={reason === r.value}
                onClick={() => setReason(r.value)}
                className={cx('w-full text-left p-3 rounded-2xl border-2 text-sm transition', reason === r.value ? 'border-bad bg-bad-soft' : 'border-line hover:border-muted/40')}
              >
                <span className="font-bold">{r.label}</span>
                {r.hint && <span className="block text-xs text-muted">{r.hint}</span>}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder={reason === 'wrong_answer' ? 'What should the answer be? (optional)' : 'Add details (optional)'}
            className="mt-3 w-full p-3 rounded-2xl border-2 border-line bg-bg text-base sm:text-sm outline-none focus:border-brand resize-none"
          />
          {status === 'error' && <p className="mt-2 text-sm font-semibold text-bad">Couldn't send the report: {err}</p>}
        </>
      )}
    </Sheet>
  );
}
