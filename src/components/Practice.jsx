import { useEffect, useMemo, useState } from 'react';
import { Award, ChevronDown, Layers, Play, RotateCcw, Search, SlidersHorizontal, Timer, X, Zap } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { EXAM, EXAM_SUBJECTS, MOCK_LENGTHS, formatDuration } from '../lib/exam';
import { Btn, Card, Chip, PageTitle, Segmented, SUBJECT_COLORS, cx } from './ui';

const SUBJECTS = ['PIPE', 'MDSP', 'MESL'];
const MODES = [
  { id: 'review', label: 'Quiz', icon: <Zap className="w-4 h-4" /> },
  { id: 'due', label: 'Smart', icon: <RotateCcw className="w-4 h-4" /> },
  { id: 'cards', label: 'Cards', icon: <Layers className="w-4 h-4" /> },
  { id: 'mock', label: 'Mock', icon: <Award className="w-4 h-4" /> },
];
const MODE_INFO = {
  review: 'Answer, get instant feedback and explanations. Earns XP and counts toward stats and your streak.',
  due: 'Spaced repetition: missed questions return tomorrow, correct ones after longer and longer gaps. A few minutes daily beats cramming.',
  cards: 'Fast recall — flip, then mark Got it or Again. Updates your review schedule (no stats or XP).',
  mock: `Exam conditions: one clock, no answers until you submit, flag and change freely. Passing is ${EXAM.passingAverage}% average, no subject under ${EXAM.subjectMinimum}%.`,
};

// How many questions match the filters (types empty = every type).
function useMatchCount(subject, sets, types, filterData) {
  const precomputed = useMemo(() => Array.isArray(filterData) && filterData.some((d) => typeof d.item_count === 'number'), [filterData]);
  const instant = useMemo(() => {
    if (!precomputed || !subject) return null;
    return filterData
      .filter((d) => d.subject?.trim() === subject && (!sets.length || sets.includes(d.set_name?.trim())) && (!types.length || types.includes(d.question_type?.trim())))
      .reduce((s, d) => s + (Number(d.item_count) || 0), 0);
  }, [precomputed, subject, sets, types, filterData]);
  const [fallback, setFallback] = useState(null);
  useEffect(() => {
    if (precomputed || !subject) return;
    let cancelled = false;
    (async () => {
      let q = supabase.from('questions').select('*', { count: 'exact', head: true }).eq('subject', subject);
      if (types.length) q = q.in('question_type', types);
      if (sets.length) q = q.in('set_name', sets);
      const { count } = await q;
      if (!cancelled) setFallback(count ?? 0);
    })();
    return () => { cancelled = true; };
  }, [precomputed, subject, sets, types]);
  if (!subject) return null;
  return precomputed ? instant : fallback;
}

function SubjectPicker({ value, onChange, srs, mode }) {
  const by = Object.fromEntries((srs || []).map((r) => [r.subject, r]));
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {SUBJECTS.map((s) => {
        const info = by[s];
        const empty = mode !== 'review' && mode !== 'cards' ? !info || info.bank_total === 0 : false;
        const on = value === s;
        const sub = mode === 'due' ? (empty ? 'no items' : `${info.due_now} due`) : mode === 'mock' ? `${EXAM_SUBJECTS[s].weight}% of exam` : info ? `${info.bank_total.toLocaleString()} items` : '';
        return (
          <button
            key={s}
            type="button"
            disabled={empty}
            onClick={() => onChange(on ? '' : s)}
            className={cx(
              'relative p-3.5 rounded-2xl border-2 text-left transition-all active:scale-[.97] disabled:opacity-40',
              on ? 'bg-card border-brand shadow-[0_4px_0_0_var(--brand)]' : 'bg-card border-line hover:border-muted/40'
            )}
          >
            <span className="block w-2.5 h-2.5 rounded-full mb-2" style={{ background: SUBJECT_COLORS[s] }} />
            <span className="block font-black text-lg leading-none">{s}</span>
            <span className="block text-[11px] font-bold text-muted mt-1.5 num">{sub}</span>
          </button>
        );
      })}
    </div>
  );
}

function Customize({ subject, filterData, sets, setSets, types, setTypes }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const availSets = useMemo(
    () => [...new Set((filterData || []).filter((d) => d.subject?.trim() === subject).map((d) => d.set_name?.trim()).filter(Boolean))].sort(),
    [subject, filterData]
  );
  const availTypes = useMemo(() => {
    let rel = (filterData || []).filter((d) => d.subject?.trim() === subject);
    if (sets.length) rel = rel.filter((d) => sets.includes(d.set_name?.trim()));
    return [...new Set(rel.map((d) => d.question_type?.trim()).filter(Boolean))].sort();
  }, [subject, sets, filterData]);
  const shown = availSets.filter((s) => s.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const active = sets.length + types.length;

  return (
    <Card className="overflow-hidden">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between p-4 font-extrabold text-sm">
        <span className="flex items-center gap-2"><SlidersHorizontal className="w-4 h-4 text-muted" /> Customize <span className="text-muted font-semibold">{active ? `· ${sets.length || 'all'} sets, ${types.length || 'all'} types` : '· all sets & types'}</span></span>
        <ChevronDown className={cx('w-4 h-4 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4 anim-rise">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-muted">Question type</span>
              {types.length > 0 && <button type="button" onClick={() => setTypes([])} className="text-xs font-bold text-brand">Clear</button>}
            </div>
            <div className="flex flex-wrap gap-2">
              {availTypes.map((t) => <Chip key={t} active={types.includes(t)} onClick={() => toggle(types, setTypes, t)}>{t}</Chip>)}
              {availTypes.length === 0 && <span className="text-xs text-muted">No question types available</span>}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-muted">Sets ({availSets.length})</span>
              {sets.length > 0 && <button type="button" onClick={() => setSets([])} className="text-xs font-bold text-brand">{sets.length} selected · Clear</button>}
            </div>
            {availSets.length > 8 && (
              <div className="relative mb-2.5">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && shown.length === 1) { e.preventDefault(); toggle(sets, setSets, shown[0]); } }}
                  placeholder={`Filter ${availSets.length} sets…`}
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-bg border-2 border-line text-base sm:text-sm outline-none focus:border-brand"
                />
                {q && <button type="button" onClick={() => setQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" aria-label="Clear"><X className="w-4 h-4" /></button>}
              </div>
            )}
            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
              {shown.map((s) => <Chip key={s} active={sets.includes(s)} onClick={() => toggle(sets, setSets, s)}>{s}</Chip>)}
              {shown.length === 0 && <span className="text-xs text-muted">No sets match “{q}”</span>}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

const COUNTS = [10, 25, 50, 100, 1000];

export default function Practice({ srs, filterData, savedMock, actions, prefill }) {
  const [mode, setMode] = useState(() => { try { return localStorage.getItem('practiceMode') || 'review'; } catch { return 'review'; } });
  const [subject, setSubject] = useState(prefill || (() => { try { return localStorage.getItem('lastSubject') || ''; } catch { return ''; } })());
  const [sets, setSets] = useState([]);
  const [types, setTypes] = useState([]);
  const [count, setCount] = useState(25);
  const [mockLen, setMockLen] = useState('full');
  const [recent, setRecent] = useState(null);

  useEffect(() => { if (prefill) setSubject(prefill); }, [prefill]);
  useEffect(() => { try { localStorage.setItem('practiceMode', mode); } catch { /* ignore */ } }, [mode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s?.session?.user?.id;
      if (!uid) return;
      const { data } = await supabase.from('study_history').select('id, created_at, score, total, details').eq('user_id', uid).eq('mode', 'mock').order('created_at', { ascending: false }).limit(5);
      if (!cancelled && data) {
        setRecent(data.map((r) => ({ id: r.id, date: r.created_at, pct: r.total ? Math.round((r.score / r.total) * 100) : 0, total: r.total, subject: r.details?.[0]?.subject || '' })));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const pickSubject = (s) => { setSubject(s); setSets([]); setTypes([]); if (s) try { localStorage.setItem('lastSubject', s); } catch { /* ignore */ } };
  const match = useMatchCount(subject, sets, types, filterData);
  const by = Object.fromEntries((srs || []).map((r) => [r.subject, r]));
  const info = by[subject];
  const due = subject ? info?.due_now ?? 0 : null;
  const len = MOCK_LENGTHS.find((l) => l.id === mockLen) || MOCK_LENGTHS[0];

  let cta = { label: 'Pick a subject to start', disabled: true, run: () => {} };
  if (mode === 'review' || mode === 'cards') {
    const n = match == null ? count : Math.min(count, match);
    cta = {
      label: subject ? `${mode === 'cards' ? 'Start flashcards' : 'Start quiz'} · ${match === 0 ? 0 : n.toLocaleString()} ${n === 1 ? 'question' : 'questions'}` : cta.label,
      disabled: !subject || match === 0,
      run: () => (mode === 'cards' ? actions.startFlash(subject, sets, types, count) : actions.startQuiz(subject, sets, types, count)),
    };
  } else if (mode === 'due') {
    cta = {
      label: !subject ? cta.label : due === 0 ? 'Nothing due — come back tomorrow' : `Review ${Math.min(due, 30)} due`,
      disabled: !subject || due === 0,
      run: () => actions.startDue(subject, 30),
    };
  } else {
    const n = Math.min(len.items, info?.bank_total || len.items);
    cta = {
      label: savedMock ? 'Finish your unfinished mock first' : subject ? `Start ${subject} mock · ${n} items` : cta.label,
      disabled: !subject || !!savedMock,
      run: () => actions.startMock(subject, mockLen),
    };
  }

  return (
    <div className="pb-4">
      <PageTitle title="Practice" sub="Pick a mode, pick a subject, go." />
      <Segmented options={MODES} value={mode} onChange={setMode} className="mb-2" />
      <p className="text-xs text-muted px-1 mb-4 min-h-8">{MODE_INFO[mode]}</p>

      <div className="space-y-4" key={mode}>
        <div className="anim-rise"><SubjectPicker value={subject} onChange={pickSubject} srs={srs} mode={mode} /></div>

        {(mode === 'review' || mode === 'cards') && subject && (
          <div className="space-y-4 anim-rise">
            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-muted">How many?</span>
                {match != null && <span className="text-xs font-bold text-brand num">{match.toLocaleString()} available</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                {COUNTS.filter((c) => mode === 'review' || c <= 100).map((c) => (
                  <Chip key={c} active={count === c} onClick={() => setCount(c)}>{c === 1000 ? 'All' : c}</Chip>
                ))}
              </div>
            </Card>
            <Customize subject={subject} filterData={filterData} sets={sets} setSets={setSets} types={types} setTypes={setTypes} />
          </div>
        )}

        {mode === 'due' && subject && info && (
          <Card className="p-4 anim-rise">
            <div className="grid grid-cols-3 text-center">
              {[['Due now', info.due_now], ['Tomorrow', info.due_tomorrow || 0], ['Seen', `${info.seen}/${info.bank_total}`]].map(([l, v]) => (
                <div key={l}>
                  <div className="text-2xl font-black num">{v}</div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-muted">{l}</div>
                </div>
              ))}
            </div>
            {info.due_now > 30 && (
              <Btn variant="soft" className="w-full mt-4" onClick={() => actions.startDue(subject, 100)}>Catch up · {Math.min(info.due_now, 100)} items</Btn>
            )}
          </Card>
        )}

        {mode === 'mock' && (
          <div className="space-y-4 anim-rise">
            <Card className="p-4">
              <div className="text-[11px] font-black uppercase tracking-wider text-muted mb-3">Length</div>
              <div className="grid grid-cols-3 gap-2.5">
                {MOCK_LENGTHS.map((l) => (
                  <button key={l.id} type="button" onClick={() => setMockLen(l.id)} className={cx('p-3 rounded-2xl border-2 text-left transition active:scale-95', mockLen === l.id ? 'border-brand bg-brand-soft' : 'border-line')}>
                    <div className="font-black">{l.label}</div>
                    <div className="text-[11px] font-bold text-muted mt-0.5">{l.items} items · {l.minutes >= 60 ? `${l.minutes / 60}h` : `${l.minutes}m`}</div>
                  </button>
                ))}
              </div>
            </Card>
            {savedMock && (
              <Card className="p-4 flex items-center gap-3 border-brand/40">
                <Timer className="w-5 h-5 text-brand shrink-0" />
                <div className="flex-1 min-w-0 text-sm">
                  <div className="font-black">Unfinished {savedMock.subject} mock</div>
                  <div className="text-xs text-muted">{Object.keys(savedMock.answers || {}).length}/{savedMock.questions.length} answered</div>
                </div>
                <Btn variant="ghost" size="sm" onClick={actions.discardMock}>Discard</Btn>
                <Btn size="sm" onClick={actions.resumeMock}>Resume</Btn>
              </Card>
            )}
            {recent && recent.length > 0 && (
              <Card className="p-4">
                <div className="text-[11px] font-black uppercase tracking-wider text-muted mb-2.5">Recent mocks</div>
                <ul className="space-y-1.5">
                  {recent.map((m) => (
                    <li key={m.id} className="flex items-center justify-between text-sm px-3 py-2 rounded-xl bg-soft">
                      <span className="font-semibold text-muted">{m.subject} · {m.total} items · {new Date(m.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                      <span className={cx('font-black num', m.pct >= EXAM.passingAverage ? 'text-good' : m.pct >= EXAM.subjectMinimum ? 'text-gold' : 'text-bad')}>{m.pct}%</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
      </div>

      <div className="sticky bottom-[calc(64px+max(0px,var(--safe-b)-20px))] md:bottom-4 pt-4 mt-2 z-10 bg-gradient-to-t from-bg via-bg to-transparent">
        <Btn size="lg" className="w-full" onClick={cta.run} disabled={cta.disabled}>
          {!cta.disabled && <Play className="w-5 h-5 fill-current" />} {cta.label}
        </Btn>
      </div>
    </div>
  );
}
