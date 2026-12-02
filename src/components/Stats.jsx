import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Flame, Lock, Trophy } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { manilaToday } from '../lib/exam';
import { badgesOf, streakOf } from '../lib/gamify';
import { Bar, Card, Chip, Empty, PageTitle, Ring, Segmented, cx } from './ui';

const SUBJECTS = ['PIPE', 'MDSP', 'MESL'];
const pct = (c, t) => (t > 0 ? Math.round((c / t) * 100) : 0);

function aggregate(stats, subj) {
  if (subj !== 'Overall') return stats.subjects[subj] || { correct: 0, total: 0, types: {}, topics: {} };
  const s = { correct: 0, total: 0, types: {}, topics: {} };
  SUBJECTS.forEach((k) => {
    const d = stats.subjects[k];
    if (!d) return;
    s.total += d.total || 0;
    s.correct += d.correct || 0;
    Object.entries(d.types || {}).forEach(([t, v]) => {
      s.types[t] = s.types[t] || { correct: 0, total: 0 };
      s.types[t].correct += v.correct || 0;
      s.types[t].total += v.total || 0;
    });
    Object.entries(d.topics || {}).forEach(([t, v]) => {
      s.topics[t] = s.topics[t] || { correct: 0, total: 0 };
      s.topics[t].correct += v.correct || 0;
      s.topics[t].total += v.total || 0;
    });
  });
  return s;
}

function Heatmap({ history }) {
  const [base, setBase] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [sel, setSel] = useState(null);
  const today = manilaToday();
  const y = base.getFullYear();
  const m = base.getMonth();
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let d = 1; d <= days; d++) {
    const date = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ d, date, count: Number(history[date]) || 0 });
  }
  const level = (n) => (n === 0 ? 0 : n <= 10 ? 1 : n <= 30 ? 2 : n <= 60 ? 3 : 4);
  const shade = ['var(--soft)', 'color-mix(in srgb, var(--good) 30%, var(--soft))', 'color-mix(in srgb, var(--good) 55%, var(--soft))', 'color-mix(in srgb, var(--good) 80%, var(--soft))', 'var(--good)'];
  const monthTotal = cells.reduce((s, c) => s + (c?.count || 0), 0);
  const go = (n) => { setBase(new Date(y, m + n, 1)); setSel(null); };

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-black">{base.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div>
          <div className="text-xs text-muted num">{monthTotal.toLocaleString()} items this month</div>
        </div>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => go(-1)} className="p-2 rounded-xl border-2 border-line text-muted hover:text-ink" aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
          <button type="button" onClick={() => go(1)} className="p-2 rounded-xl border-2 border-line text-muted hover:text-ink" aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center mb-1.5">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="text-[10px] font-black text-muted">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((c, i) =>
          c ? (
            <button
              key={c.date}
              type="button"
              onClick={() => setSel(c)}
              title={`${c.date}: ${c.count} items`}
              className={cx('aspect-square rounded-lg text-[11px] font-bold transition active:scale-90', c.count > 0 && level(c.count) >= 3 ? 'text-white' : 'text-muted', c.date === today && 'ring-2 ring-brand', sel?.date === c.date && 'outline-2 outline-ink')}
              style={{ background: shade[level(c.count)] }}
            >
              {c.d}
            </button>
          ) : <div key={`e${i}`} />
        )}
      </div>
      <div className="flex items-center justify-between mt-4 pt-3 border-t border-line text-xs text-muted">
        <span className="font-semibold">{sel ? `${sel.date}: ${sel.count} items` : 'Tap a day for details'}</span>
        <span className="flex items-center gap-1">Less {shade.map((s, i) => <span key={i} className="w-3 h-3 rounded" style={{ background: s }} />)} More</span>
      </div>
    </Card>
  );
}

function Overview({ stats }) {
  const [subj, setSubj] = useState('Overall');
  const [sortWeak, setSortWeak] = useState(true);
  const s = useMemo(() => aggregate(stats, subj), [stats, subj]);
  const streak = streakOf(stats.history);
  const badges = badgesOf(stats, streak);
  const acc = pct(s.correct, s.total);
  const avg = stats.totalQuestions ? Math.round(stats.totalTimeSpent / stats.totalQuestions) : 0;
  const topics = Object.entries(s.topics)
    .map(([name, t]) => ({ name, acc: pct(t.correct, t.total), total: t.total }))
    .sort((a, b) => (sortWeak ? a.acc - b.acc || b.total - a.total : b.total - a.total));
  const ps = s.types['Problem Solving'] || { correct: 0, total: 0 };
  const el = s.types['Elements'] || { correct: 0, total: 0 };
  const weakest = topics.filter((t) => t.total >= 5).sort((a, b) => a.acc - b.acc)[0];

  return (
    <div className="space-y-4 stagger">
      <div className="flex gap-2 flex-wrap">
        {['Overall', ...SUBJECTS].map((x) => <Chip key={x} active={subj === x} onClick={() => setSubj(x)}>{x}</Chip>)}
      </div>

      <Card className="p-5">
        <div className="flex items-center gap-5">
          <Ring value={acc} size={104} stroke={11} color={acc >= 70 ? 'var(--good)' : acc >= 50 ? 'var(--gold)' : 'var(--bad)'}>
            <span className="text-2xl font-black num">{acc}%</span>
          </Ring>
          <div className="flex-1 grid grid-cols-2 gap-x-4 gap-y-3">
            <div><div className="text-xl font-black num">{s.total.toLocaleString()}</div><div className="text-[11px] font-black uppercase tracking-wider text-muted">Answered</div></div>
            <div><div className="text-xl font-black num">{Math.floor(avg / 60)}:{String(avg % 60).padStart(2, '0')}</div><div className="text-[11px] font-black uppercase tracking-wider text-muted">Avg time</div></div>
            <div><div className="text-xl font-black num flex items-center gap-1"><Flame className="w-4 h-4 text-fire fill-current" />{streak.current}</div><div className="text-[11px] font-black uppercase tracking-wider text-muted">Streak</div></div>
            <div><div className="text-xl font-black num">{streak.best}</div><div className="text-[11px] font-black uppercase tracking-wider text-muted">Best streak</div></div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-5">
          {[['Problem Solving', ps, 'var(--brand)'], ['Elements', el, 'var(--good)']].map(([label, v, color]) => (
            <div key={label} className="p-3 rounded-2xl bg-soft">
              <div className="flex justify-between text-xs font-extrabold mb-1.5"><span>{label}</span><span className="num">{pct(v.correct, v.total)}%</span></div>
              <Bar value={pct(v.correct, v.total)} color={color} height={6} />
              <div className="text-[10px] font-bold text-muted mt-1.5 num">{v.total.toLocaleString()} items</div>
            </div>
          ))}
        </div>
      </Card>

      {weakest && (
        <div className="p-4 rounded-3xl bg-bad-soft flex items-center gap-3">
          <div className="text-bad font-black text-2xl num">{weakest.acc}%</div>
          <div className="text-sm min-w-0"><div className="font-black truncate">Focus area: {weakest.name}</div><div className="text-xs text-muted">Your weakest topic with 5+ items — drill it in Smart Review.</div></div>
        </div>
      )}

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-black">Topic mastery</h3>
          <div className="flex gap-1 text-xs font-extrabold bg-soft p-0.5 rounded-lg">
            <button type="button" onClick={() => setSortWeak(true)} className={cx('px-2.5 py-1 rounded-md', sortWeak ? 'bg-card shadow-sm' : 'text-muted')}>Weakest</button>
            <button type="button" onClick={() => setSortWeak(false)} className={cx('px-2.5 py-1 rounded-md', !sortWeak ? 'bg-card shadow-sm' : 'text-muted')}>Most done</button>
          </div>
        </div>
        {topics.length === 0 ? (
          <p className="text-sm text-muted text-center py-6">No topic data for {subj} yet.</p>
        ) : (
          <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
            {topics.map((t) => (
              <div key={t.name}>
                <div className="flex justify-between text-sm mb-1.5 font-bold">
                  <span className="truncate pr-3">{t.name} <span className="text-xs font-semibold text-muted">({t.total})</span></span>
                  <span className={cx('num', t.acc < 50 ? 'text-bad' : t.acc < 70 ? 'text-gold' : 'text-good')}>{t.acc}%</span>
                </div>
                <Bar value={t.acc} color={t.acc < 50 ? 'var(--bad)' : t.acc < 70 ? 'var(--gold)' : 'var(--good)'} height={7} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Heatmap history={stats.history || {}} />

      <Card className="p-5">
        <h3 className="font-black mb-4 flex items-center gap-2"><Trophy className="w-5 h-5 text-gold" /> Achievements <span className="text-xs font-bold text-muted">{badges.filter((b) => b.earned).length}/{badges.length}</span></h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {badges.map((b) => (
            <div key={b.id} className={cx('p-3 rounded-2xl border-2 text-center', b.earned ? 'bg-gold-soft border-gold/40' : 'bg-soft border-transparent')}>
              <div className={cx('w-10 h-10 rounded-2xl mx-auto flex items-center justify-center mb-2', b.earned ? 'bg-gold text-white' : 'bg-card text-muted')}>
                {b.earned ? <Trophy className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
              </div>
              <div className="text-xs font-black leading-tight">{b.label}</div>
              <div className="text-[10px] text-muted font-semibold mt-0.5 leading-tight">{b.desc}</div>
              {!b.earned && <div className="mt-2"><Bar value={b.pct} color="var(--gold)" height={4} /></div>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function History({ userId }) {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    supabase.from('study_history').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(30).then(({ data }) => setRows(data || []));
  }, [userId]);

  if (!rows) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-20" />)}</div>;
  if (!rows.length) return <Empty icon={<Check className="w-7 h-7" />} title="No sessions yet" hint="Finish a quiz and it will show up here with every question you missed." />;

  return (
    <div className="space-y-3 stagger">
      {rows.map((r) => {
        const p = r.total ? Math.round((r.score / r.total) * 100) : 0;
        const missed = r.details?.filter((q) => !q.isCorrect) || [];
        const right = r.details?.filter((q) => q.isCorrect) || [];
        const isOpen = open === r.id;
        return (
          <Card key={r.id} className="overflow-hidden">
            <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} className="w-full flex items-center gap-4 p-4 text-left hover:bg-soft/60 transition">
              <Ring value={p} size={52} stroke={6} color={p >= 70 ? 'var(--good)' : p >= 50 ? 'var(--gold)' : 'var(--bad)'}>
                <span className="text-[11px] font-black num">{p}%</span>
              </Ring>
              <div className="flex-1 min-w-0">
                <div className="font-black flex items-center gap-2 flex-wrap">
                  {r.score}/{r.total}
                  {r.mode === 'mock' && <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-brand text-white">MOCK</span>}
                  {r.mode === 'due' && <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-bad-soft text-bad">SMART</span>}
                </div>
                <div className="text-xs text-muted font-semibold">{new Date(r.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</div>
              </div>
              <ChevronRight className={cx('w-5 h-5 text-muted transition-transform', isOpen && 'rotate-90')} />
            </button>
            {isOpen && (
              <div className="px-4 pb-4 space-y-2.5 max-h-[460px] overflow-y-auto anim-rise">
                {missed.map((q, i) => (
                  <div key={`m${i}`} className="p-3.5 rounded-2xl bg-bad-soft/60 border-l-4 border-l-bad">
                    <div className="text-sm font-bold mb-1.5">{q.q}</div>
                    <div className="text-xs text-bad line-through opacity-80">{q.userAnswer || 'Skipped / timeout'}</div>
                    <div className="text-sm font-extrabold text-good-deep dark:text-good mt-0.5 flex items-center gap-1"><Check className="w-3.5 h-3.5" strokeWidth={3} />{q.correctText}</div>
                  </div>
                ))}
                {right.map((q, i) => (
                  <div key={`c${i}`} className="p-3.5 rounded-2xl bg-good-soft/60 border-l-4 border-l-good">
                    <div className="text-sm font-bold mb-1">{q.q}</div>
                    <div className="text-xs font-bold text-good-deep dark:text-good">{q.userAnswer}</div>
                  </div>
                ))}
                {!missed.length && !right.length && <p className="text-sm text-muted">No details were stored for this session.</p>}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

export default function Stats({ stats, userId }) {
  const [tab, setTab] = useState('overview');
  return (
    <div>
      <PageTitle title="Progress" sub="Know exactly where you stand." />
      <Segmented options={[{ id: 'overview', label: 'Overview' }, { id: 'history', label: 'History' }]} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'overview' ? <Overview stats={stats} /> : <History userId={userId} />}
    </div>
  );
}

