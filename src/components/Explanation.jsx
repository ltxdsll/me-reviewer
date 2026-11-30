import { Lightbulb } from 'lucide-react';

// Shows a question's explanation/solution when one has been written for it
// (questions.explanation in Supabase). Renders nothing otherwise.
export default function Explanation({ text, source = null, className = '' }) {
  if (!text || !String(text).trim()) return null;
  return (
    <div className={`p-4 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/30 ${className}`}>
      <div className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 mb-1.5 flex items-center gap-1.5">
        <Lightbulb className="w-4 h-4" /> Explanation
      </div>
      <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">{text}</div>
      {source === 'ai' && (
        <div className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
          AI-drafted explanation — tap ⚠️ and choose "Explanation is wrong or unclear" if something looks off.
        </div>
      )}
    </div>
  );
}
