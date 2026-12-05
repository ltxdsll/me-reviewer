import { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkMinus, Check, Layers, LogOut, Moon, Search, Sun, Vibrate, Volume2, VolumeX, Zap } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { levelInfo, xpOf } from '../lib/gamify';
import { prefs } from '../lib/fx';
import { Btn, Card, Chip, Empty, PageTitle, useToast, cx } from './ui';

// ---------------- Saved questions ----------------
export function Saved({ userId, actions }) {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  const [subj, setSubj] = useState('All');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('saved_items').select('*').eq('user_id', userId).order('created_at', { ascending: false }).then(({ data }) => setItems(data || []));
  }, [userId]);

  const remove = async (id) => {
    const prev = items;
    setItems((p) => p.filter((i) => i.id !== id));
    const { error } = await supabase.from('saved_items').delete().eq('id', id);
    if (error) {
      setItems(prev);
      toast("Couldn't remove it: " + error.message, { tone: 'bad' });
    }
  };

  const subjects = useMemo(() => ['All', ...new Set((items || []).map((i) => i.subject).filter(Boolean))], [items]);
  const shown = (items || []).filter((i) => (subj === 'All' || i.subject === subj) && (!q.trim() || i.question_text?.toLowerCase().includes(q.trim().toLowerCase())));

  const study = async (kind) => {
    const ids = shown.map((i) => i.question_id).filter(Boolean);
    if (!ids.length) return toast('These saved items are not linked to the question bank.', { tone: 'bad' });
    setBusy(true);
    await actions.studyQuestions(ids, kind);
    setBusy(false);
  };

  return (
    <div>
      <PageTitle title="Saved" sub={items ? `${items.length} question${items.length === 1 ? '' : 's'} bookmarked` : ' '} />
      {!items ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-24" />)}</div>
      ) : items.length === 0 ? (
        <Empty icon={<Bookmark className="w-7 h-7" />} title="Nothing saved yet" hint="Tap the bookmark on any question while you practice and it will wait for you here." />
      ) : (
        <>
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved questions…" className="w-full pl-10 pr-4 py-3 rounded-2xl bg-card border-2 border-line text-base sm:text-sm outline-none focus:border-brand" />
          </div>
          <div className="flex items-center gap-2 flex-wrap mb-4">
            {subjects.length > 2 && subjects.map((s) => <Chip key={s} active={subj === s} onClick={() => setSubj(s)}>{s}</Chip>)}
            <div className="ml-auto flex gap-2">
              <Btn size="sm" variant="soft" disabled={busy || !shown.length} onClick={() => study('cards')}><Layers className="w-4 h-4" /> Cards</Btn>
              <Btn size="sm" disabled={busy || !shown.length} onClick={() => study('quiz')}><Zap className="w-4 h-4" /> Quiz these</Btn>
            </div>
          </div>
          <div className="space-y-3 stagger">
            {shown.map((i) => (
              <Card key={i.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-black uppercase tracking-wider text-brand">{i.subject}</span>
                  <button type="button" onClick={() => remove(i.id)} className="p-1.5 -m-1.5 rounded-lg text-muted hover:text-bad" title="Remove bookmark"><BookmarkMinus className="w-5 h-5" /></button>
                </div>
                <div className="font-bold text-[15px] whitespace-pre-line mt-1.5 mb-3">{i.question_text}</div>
                <div className="flex items-start gap-2 text-sm font-extrabold text-good-deep dark:text-good bg-good-soft rounded-xl px-3 py-2.5">
                  <Check className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={3} /> <span>{i.correct_text}</span>
                </div>
              </Card>
            ))}
            {!shown.length && <p className="text-center text-sm text-muted py-8">No matches.</p>}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- You / settings ----------------
function Toggle({ on, onChange, icon, label, sub }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="w-full flex items-center gap-3 p-4 text-left">
      <div className="w-10 h-10 rounded-xl bg-soft flex items-center justify-center text-muted">{icon}</div>
      <div className="flex-1"><div className="font-extrabold text-sm">{label}</div>{sub && <div className="text-xs text-muted">{sub}</div>}</div>
      <span className={cx('w-12 h-7 rounded-full p-1 transition-colors', on ? 'bg-good' : 'bg-line')}>
        <span className={cx('block w-5 h-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
      </span>
    </button>
  );
}

export function You({ user, stats, dailyGoal, onChangeGoal, dark, onToggleDark, pendingCount, onSync, onSignOut }) {
  const toast = useToast();
  const [sound, setSound] = useState(prefs.sound());
  const [haptics, setHaptics] = useState(prefs.haptics());
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [goalDraft, setGoalDraft] = useState(dailyGoal);
  const lv = levelInfo(xpOf(stats));
  const name = [user.user_metadata?.first_name, user.user_metadata?.last_name].filter(Boolean).join(' ') || user.email;

  useEffect(() => setGoalDraft(dailyGoal), [dailyGoal]);

  const changePw = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) toast(error.message, { tone: 'bad' });
    else { toast('Password updated', { tone: 'good' }); setPw(''); }
  };

  return (
    <div>
      <PageTitle title="You" />
      <div className="space-y-4 stagger">
        <Card className="p-5 flex items-center gap-4">
          <div className="w-16 h-16 rounded-3xl bg-brand text-white flex items-center justify-center text-2xl font-black">{(name[0] || '?').toUpperCase()}</div>
          <div className="min-w-0">
            <div className="font-black text-lg truncate">Engr. {name}</div>
            <div className="text-xs text-muted truncate">{user.email}</div>
            <div className="text-xs font-extrabold text-gold mt-1 flex items-center gap-1"><Zap className="w-3.5 h-3.5 fill-current" /> Level {lv.level} · {lv.title} · {lv.xp.toLocaleString()} XP</div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-black mb-1">Daily goal</div>
          <p className="text-xs text-muted mb-3">Items to answer each day. Hit it to keep your streak glowing.</p>
          <div className="flex flex-wrap gap-2 items-center">
            {[25, 50, 100, 150].map((n) => <Chip key={n} active={dailyGoal === n} onClick={() => onChangeGoal(n)}>{n}</Chip>)}
            <form className="flex gap-2 ml-auto" onSubmit={(e) => { e.preventDefault(); onChangeGoal(goalDraft); }}>
              <input type="number" min={5} max={500} value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} className="w-20 px-3 py-2 rounded-xl bg-bg border-2 border-line text-base sm:text-sm font-bold outline-none focus:border-brand" aria-label="Custom daily goal" />
              <Btn size="sm" variant="soft" type="submit">Set</Btn>
            </form>
          </div>
        </Card>

        <Card className="divide-y divide-line overflow-hidden">
          <Toggle on={dark} onChange={onToggleDark} icon={dark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />} label="Dark mode" sub="Easier on the eyes at night" />
          <Toggle on={sound} onChange={(v) => { setSound(v); prefs.set('sound', v); }} icon={sound ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />} label="Sound effects" sub="Right and wrong chimes. Silent mode mutes them on iPhone" />
          <Toggle on={haptics} onChange={(v) => { setHaptics(v); prefs.set('haptics', v); }} icon={<Vibrate className="w-5 h-5" />} label="Haptics" sub="Vibration on Android; very limited on iPhone" />
        </Card>

        {pendingCount > 0 && (
          <Card className="p-4 flex items-center gap-3 border-gold/50">
            <div className="flex-1 text-sm"><div className="font-black">{pendingCount} session{pendingCount > 1 ? 's' : ''} not synced</div><div className="text-xs text-muted">Saved on this device; they upload automatically.</div></div>
            <Btn size="sm" onClick={onSync}>Sync now</Btn>
          </Card>
        )}

        <Card className="p-5">
          <div className="font-black mb-3">Change password</div>
          <form onSubmit={changePw} className="flex gap-2">
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (min. 6)" minLength={6} required autoComplete="new-password" className="flex-1 min-w-0 px-4 py-3 rounded-2xl bg-bg border-2 border-line text-base sm:text-sm outline-none focus:border-brand" />
            <Btn type="submit" disabled={busy}>Update</Btn>
          </form>
        </Card>

        <Btn variant="soft" size="lg" className="w-full !text-bad" onClick={onSignOut}><LogOut className="w-5 h-5" /> Log out</Btn>
        <p className="text-center text-[11px] text-muted pt-1">MELE Reviewer 2.0 (preview)</p>
      </div>
    </div>
  );
}
