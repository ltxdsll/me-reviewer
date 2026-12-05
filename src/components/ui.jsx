import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb, X } from 'lucide-react';

export const cx = (...a) => a.filter(Boolean).join(' ');

// ---------- Button (chunky, tactile) ----------
const BTN = {
  primary: 'bg-brand text-white shadow-[0_4px_0_0_var(--brand-deep)] active:shadow-[0_0_0_0_var(--brand-deep)] active:translate-y-1',
  good: 'bg-good text-white shadow-[0_4px_0_0_var(--good-deep)] active:shadow-[0_0_0_0_var(--good-deep)] active:translate-y-1',
  danger: 'bg-bad text-white shadow-[0_4px_0_0_var(--bad-deep)] active:shadow-[0_0_0_0_var(--bad-deep)] active:translate-y-1',
  soft: 'bg-card text-ink border-2 border-line hover:bg-soft active:scale-[.98]',
  ghost: 'text-muted hover:text-ink hover:bg-soft active:scale-[.98]',
};
export function Btn({ variant = 'primary', size = 'md', className, children, ...rest }) {
  const sizes = { sm: 'px-3.5 py-2 text-sm rounded-xl', md: 'px-5 py-3 text-[15px] rounded-2xl', lg: 'px-6 py-4 text-base rounded-2xl' };
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 font-extrabold tracking-tight transition-all select-none disabled:opacity-40 disabled:pointer-events-none',
        BTN[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  );
}

export function Card({ className, children, ...rest }) {
  return (
    <div {...rest} className={cx('bg-card border border-line rounded-3xl', className)}>
      {children}
    </div>
  );
}

export function Chip({ active, onClick, children, className, tone = 'brand' }) {
  const on = { brand: 'bg-brand text-white border-brand', good: 'bg-good text-white border-good' }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'px-3.5 py-2 rounded-xl border-2 text-sm font-bold transition-all active:scale-95',
        active ? on : 'bg-card border-line text-muted hover:text-ink hover:border-muted/40',
        className
      )}
    >
      {children}
    </button>
  );
}

export function Segmented({ options, value, onChange, className }) {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className={cx('relative grid bg-soft p-1 rounded-2xl', className)} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <div
        className="absolute top-1 bottom-1 left-1 bg-card rounded-xl shadow-sm transition-transform duration-300 ease-out"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${i * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={cx('relative z-10 py-2.5 text-[13px] sm:text-sm font-extrabold rounded-xl transition-colors flex items-center justify-center gap-1.5', value === o.id ? 'text-ink' : 'text-muted')}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Progress ring ----------
export function Ring({ value = 0, size = 96, stroke = 10, color = 'var(--brand)', track = 'var(--soft)', children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * pct) / 100}
          style={{ transition: 'stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Bar({ value, color = 'var(--brand)', height = 8, mark }) {
  return (
    <div className="relative w-full bg-soft rounded-full overflow-hidden" style={{ height }}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
      {mark != null && <div className="absolute top-0 bottom-0 w-0.5 bg-ink/40" style={{ left: `${mark}%` }} />}
    </div>
  );
}

// Count-up number for rewarding reveals.
export function CountUp({ to, duration = 900, suffix = '', className }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);
  return <span className={cx('num', className)}>{v.toLocaleString()}{suffix}</span>;
}

// ---------- Sheet (bottom sheet on phones, dialog on desktop) ----------
export function Sheet({ open, onClose, title, children, footer, z = 60 }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] anim-fade" style={{ zIndex: z }} onClick={() => onClose?.()}>
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col bg-card rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl anim-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
          <h3 className="font-black text-lg tracking-tight">{title}</h3>
          <button type="button" onClick={() => onClose?.()} className="p-1.5 rounded-xl text-muted hover:text-ink hover:bg-soft" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 pb-5 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 pt-1 pb-[max(20px,var(--safe-b))] shrink-0">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

// ---------- Toasts ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const id = useRef(0);
  const push = useCallback((msg, opts = {}) => {
    const key = ++id.current;
    setItems((p) => [...p.slice(-2), { key, msg, tone: opts.tone || 'ink', icon: opts.icon }]);
    const ms = opts.ms || 2600;
    // Start the fade-out first, then remove once it has finished.
    setTimeout(() => setItems((p) => p.map((t) => (t.key === key ? { ...t, leaving: true } : t))), ms - 400);
    setTimeout(() => setItems((p) => p.filter((t) => t.key !== key)), ms);
  }, []);
  const tones = { ink: 'bg-ink text-bg', good: 'bg-good text-white', bad: 'bg-bad text-white', brand: 'bg-brand text-white' };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed left-0 right-0 top-[calc(var(--safe-t)+8px)] z-[90] flex flex-col items-center gap-2 pointer-events-none px-4">
        {items.map((t) => (
          <div key={t.key} className={cx(t.leaving ? 'anim-toast-out' : 'anim-toast-in', 'px-4 py-2.5 rounded-2xl text-sm font-bold shadow-xl flex items-center gap-2 max-w-sm', tones[t.tone])}>
            {t.icon}
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Content bits ----------
export function Explanation({ text, source, className }) {
  if (!text || !String(text).trim()) return null;
  return (
    <div className={cx('p-4 rounded-2xl bg-brand-soft', className)}>
      <div className="text-[11px] font-black uppercase tracking-wider text-brand mb-1.5 flex items-center gap-1.5">
        <Lightbulb className="w-4 h-4" /> Explanation
      </div>
      <div className="text-sm leading-relaxed whitespace-pre-line">{text}</div>
      {source === 'ai' && (
        <div className="mt-2 text-[11px] text-muted">AI-drafted — if something looks off, tap the flag and report it.</div>
      )}
    </div>
  );
}

export function WhyWrong({ res }) {
  const picked = res.userKey && res.question.choices?.find((c) => c.key === res.userKey);
  if (!picked?.note || picked.key === res.question.correct_key) return null;
  return (
    <div className="mt-3 p-3 rounded-2xl bg-bad-soft text-sm">
      <span className="font-extrabold text-bad">Why “{picked.text}” is wrong: </span>
      {picked.note}
    </div>
  );
}

export function Empty({ icon, title, hint, children }) {
  return (
    <div className="text-center py-14 px-6 anim-fade">
      <div className="w-16 h-16 rounded-3xl bg-soft text-muted flex items-center justify-center mx-auto mb-4">{icon}</div>
      <div className="font-black text-lg">{title}</div>
      {hint && <p className="text-sm text-muted mt-1 max-w-xs mx-auto">{hint}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function PageTitle({ title, sub, right }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-[28px] leading-8 font-black tracking-tight">{title}</h1>
        {sub && <p className="text-sm text-muted mt-1">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export const SUBJECT_COLORS = { PIPE: '#5b5bf0', MDSP: '#ff7a1a', MESL: '#1fa855' };
