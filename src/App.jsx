import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Bookmark, CloudOff, Dumbbell, Flame, House, LoaderCircle, RefreshCw, User } from 'lucide-react';
import { supabase } from './lib/supabaseClient';
import { formatQuestion, shuffle } from './lib/questions';
import { flushPending, getPending, queueSession } from './lib/quizSync';
import { MOCK_LENGTHS, manilaToday } from './lib/exam';
import { clearMock, loadMock, newMockState } from './lib/mockExam';
import { streakOf, xpOf } from './lib/gamify';
import { CompleteProfile, Login } from './components/Auth';
import Home from './components/Home';
import Practice from './components/Practice';
import Stats from './components/Stats';
import { Saved, You } from './components/Library';
import Quiz from './components/Quiz';
import Flashcards from './components/Flashcards';
import Mock from './components/Mock';
import Results from './components/Results';
import { Btn, Sheet, ToastProvider, cx, useToast } from './components/ui';

const SUBJECTS = ['PIPE', 'MDSP', 'MESL'];
const TABS = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'practice', label: 'Practice', icon: Dumbbell },
  { id: 'stats', label: 'Progress', icon: BarChart3 },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'you', label: 'You', icon: User },
];

function normalizeStats(raw) {
  const s = { totalQuestions: 0, correctAnswers: 0, totalTimeSpent: 0, totalQuizzes: 0, history: {}, ...(raw || {}) };
  s.history = s.history || {};
  s.subjects = s.subjects || {};
  SUBJECTS.forEach((k) => { if (!s.subjects[k]) s.subjects[k] = { correct: 0, total: 0, types: {}, topics: {} }; });
  Object.values(s.subjects).forEach((x) => { x.types = x.types || {}; x.topics = x.topics || {}; });
  return s;
}

export default function App() {
  return (
    <ToastProvider>
      <Root />
    </ToastProvider>
  );
}

function Root() {
  const toast = useToast();
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  const [tab, setTab] = useState('home');
  const [prefill, setPrefill] = useState(null);
  const [screen, setScreen] = useState(null); // null | quiz | flash | mock | results
  const [stats, setStats] = useState(null);
  const [srs, setSrs] = useState(null);
  const [filterData, setFilterData] = useState([]);
  const [dailyGoal, setDailyGoal] = useState(50);

  const [questions, setQuestions] = useState([]);
  const [quizMode, setQuizMode] = useState('review');
  const [mockState, setMockState] = useState(null);
  const [mockInfo, setMockInfo] = useState(null);
  const [outcome, setOutcome] = useState(null); // { results, score, bestCombo, before }
  const [saveStatus, setSaveStatus] = useState('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const [starting, setStarting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const lastRun = useRef(null);
  const loadedUser = useRef(null);

  const user = session?.user;
  const userId = user?.id;

  const loadSrs = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_srs_summary');
    if (error) console.error('Error loading review summary:', error);
    else setSrs(data || []);
  }, []);

  const syncPending = useCallback(async (uid) => {
    if (!uid || getPending(uid).length === 0) {
      setPendingCount(0);
      return;
    }
    setSaveStatus('saving');
    const { stats: server, remaining } = await flushPending(uid);
    if (server) setStats(normalizeStats(server));
    setPendingCount(remaining);
    setSaveStatus(remaining ? 'pending' : 'saved');
    loadSrs();
  }, [loadSrs]);

  const loadAll = useCallback(async (u) => {
    setDailyGoal(Number(u.user_metadata?.daily_goal) || 50);
    const { data } = await supabase.from('user_stats').select('stats_data').eq('user_id', u.id).maybeSingle();
    setStats(normalizeStats(data?.stats_data));
    supabase.from('unique_filters').select('*').then(({ data: f, error }) => {
      if (error) console.error('Error fetching filters:', error);
      if (f) setFilterData(f);
    });
    loadSrs();
    syncPending(u.id);
  }, [loadSrs, syncPending]);

  useEffect(() => {
    const handle = async (s) => {
      setSession(s);
      if (!s) {
        loadedUser.current = null;
        setStats(null);
      } else if (!s.user.user_metadata?.last_name) {
        setNeedsProfile(true);
      } else {
        setNeedsProfile(false);
        // Token refreshes and profile edits fire this too; only load once per login.
        if (loadedUser.current !== s.user.id) {
          loadedUser.current = s.user.id;
          await loadAll(s.user);
        }
      }
      setAuthLoading(false);
    };
    supabase.auth.getSession().then(({ data: { session: s } }) => handle(s));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => handle(s));
    return () => subscription.unsubscribe();
  }, [loadAll]);

  useEffect(() => {
    if (!userId) return;
    const onOnline = () => syncPending(userId);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [userId, syncPending]);

  const toggleDark = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    setDark(next);
  };

  const changeGoal = async (goal) => {
    const n = Math.max(5, Math.min(500, Math.round(Number(goal) || 0)));
    setDailyGoal(n);
    const { error } = await supabase.auth.updateUser({ data: { daily_goal: n } });
    if (error) toast("Couldn't save your goal: " + error.message, { tone: 'bad' });
    else toast(`Daily goal set to ${n}`, { tone: 'good' });
  };

  const go = (t, subject = null) => {
    setTab(t);
    setPrefill(subject);
    window.scrollTo({ top: 0 });
  };

  // ------------------------------------------------------------- starting sessions
  const fetchQuestions = async (subject, sets, types, limit) => {
    const { data, error } = await supabase.rpc('get_random_questions', {
      p_subject: subject,
      p_sets: sets?.length ? sets : null,
      p_types: types?.length ? types : null,
      p_limit: limit,
    });
    if (error) throw error;
    return data?.length ? data.map(formatQuestion) : null;
  };

  const run = async (fn) => {
    if (starting) return;
    setStarting(true);
    try {
      await fn();
    } catch (e) {
      toast(e?.message || 'Something went wrong.', { tone: 'bad' });
    }
    setStarting(false);
  };

  const begin = (list, mode, target) => {
    setQuestions(list);
    setQuizMode(mode);
    setMockInfo(null);
    setScreen(target);
  };

  const actions = {
    startQuiz: (subject, sets, types, limit) => {
      lastRun.current = () => actions.startQuiz(subject, sets, types, limit);
      return run(async () => {
        const list = await fetchQuestions(subject, sets, types, limit);
        if (!list) return toast('No questions found for those filters.', { tone: 'bad' });
        begin(list, 'review', 'quiz');
      });
    },
    startFlash: (subject, sets, types, limit) =>
      run(async () => {
        const list = await fetchQuestions(subject, sets, types, limit);
        if (!list) return toast('No questions found for those filters.', { tone: 'bad' });
        begin(list, 'review', 'flash');
      }),
    startDue: (subject, limit) => {
      lastRun.current = () => actions.startDue(subject, limit);
      return run(async () => {
        const { data, error } = await supabase.rpc('get_due_questions', { p_subject: subject, p_limit: limit });
        if (error) throw error;
        if (!data?.length) return toast(`Nothing due for ${subject} right now. Nice work!`, { tone: 'good' });
        begin(data.map(formatQuestion), 'due', 'quiz');
      });
    },
    startMock: (subject, lengthId) =>
      run(async () => {
        const len = MOCK_LENGTHS.find((l) => l.id === lengthId) || MOCK_LENGTHS[0];
        const list = await fetchQuestions(subject, null, null, len.items);
        if (!list) return toast(`No ${subject} questions available yet.`, { tone: 'bad' });
        setMockState(newMockState({ subject, lengthId: len.id, questions: list, minutes: len.minutes }));
        setScreen('mock');
      }),
    resumeMock: () => {
      const saved = loadMock(userId);
      if (saved) {
        setMockState(saved);
        setScreen('mock');
      }
    },
    discardMock: () => setConfirmDiscard(true),
    studyQuestions: (ids, kind) =>
      run(async () => {
        const { data, error } = await supabase.from('questions').select('*').in('id', ids.slice(0, 200));
        if (error) throw error;
        if (!data?.length) return toast('Those questions are no longer in the bank.', { tone: 'bad' });
        begin(shuffle(data.map(formatQuestion)), 'review', kind === 'cards' ? 'flash' : 'quiz');
      }),
  };

  // ------------------------------------------------------------- finishing sessions
  const handleComplete = async (results, score, bestCombo = 0, modeOverride) => {
    const mode = modeOverride || quizMode;
    const today = manilaToday();
    setOutcome({
      results,
      score,
      bestCombo,
      mock: mode === 'mock' ? mockInfo : null,
      before: { xp: xpOf(stats), history: stats?.history || {}, doneToday: Number(stats?.history?.[today] || 0) },
    });
    queueSession(userId, {
      p_mode: mode,
      p_session_id: crypto.randomUUID(),
      p_score: score,
      p_total: results.length,
      p_time_spent: Math.round(results.reduce((a, r) => a + (r.timeSpent || 0), 0)),
      p_details: results.map((r) => ({
        qid: r.question.id,
        q: r.question.question_text,
        userAnswer: r.userAnswer,
        correctText: r.question.correct_text,
        isCorrect: r.isCorrect,
        subject: r.question.subject,
        type: r.question.question_type,
        topic: r.question.topic,
      })),
    });
    setScreen('results');
    await syncPending(userId);
  };

  const handleMockSubmit = async (state, { timedOut }) => {
    const usedSec = Math.min(Date.now(), state.endsAt) - state.startedAt;
    const perItem = Math.round(usedSec / 1000 / state.questions.length);
    const results = state.questions.map((question, i) => {
      const choice = question.choices.find((c) => c.key === state.answers[i]);
      return {
        question,
        userKey: choice ? choice.key : null,
        userAnswer: choice ? choice.text : null,
        isCorrect: !!choice && choice.key === question.correct_key,
        isTimeout: false,
        timeSpent: perItem,
        skipped: !choice,
      };
    });
    const score = results.filter((r) => r.isCorrect).length;
    const info = { subject: state.subject, timeUsedSec: Math.round(usedSec / 1000), timedOut, unanswered: results.filter((r) => r.skipped).length };
    clearMock(userId);
    setMockState(null);
    setMockInfo(info);
    setQuizMode('mock');
    // handleComplete reads mockInfo from state, so pass it through the outcome directly.
    const today = manilaToday();
    setOutcome({ results, score, bestCombo: 0, mock: info, before: { xp: xpOf(stats), history: stats?.history || {}, doneToday: Number(stats?.history?.[today] || 0) } });
    queueSession(userId, {
      p_mode: 'mock',
      p_session_id: crypto.randomUUID(),
      p_score: score,
      p_total: results.length,
      p_time_spent: Math.round(results.reduce((a, r) => a + (r.timeSpent || 0), 0)),
      p_details: results.map((r) => ({
        qid: r.question.id,
        q: r.question.question_text,
        userAnswer: r.userAnswer,
        correctText: r.question.correct_text,
        isCorrect: r.isCorrect,
        subject: r.question.subject,
        type: r.question.question_type,
        topic: r.question.topic,
      })),
    });
    setScreen('results');
    await syncPending(userId);
  };

  const closeScreen = () => {
    setScreen(null);
    setOutcome(null);
    loadSrs();
  };

  // ------------------------------------------------------------- render
  if (authLoading) {
    return <div className="min-h-dvh flex items-center justify-center bg-bg"><LoaderCircle className="w-9 h-9 text-brand animate-spin" /></div>;
  }
  if (!session) return <Login />;
  if (needsProfile) return <CompleteProfile onDone={() => { setNeedsProfile(false); loadedUser.current = userId; loadAll(user); }} />;

  const streak = streakOf(stats?.history || {});
  const savedMock = userId && !mockState ? loadMock(userId) : null;

  if (screen === 'quiz' && questions.length) {
    return <Quiz key={questions[0]?.id + String(questions.length)} questions={questions} mode={quizMode} onComplete={(r, s, c) => handleComplete(r, s, c)} onQuit={closeScreen} />;
  }
  if (screen === 'flash' && questions.length) return <Flashcards questions={questions} onExit={closeScreen} />;
  if (screen === 'mock' && mockState) {
    return <Mock key={mockState.startedAt} userId={userId} initialState={mockState} onSubmit={handleMockSubmit} onExit={() => { setMockState(null); closeScreen(); }} />;
  }
  if (screen === 'results' && outcome) {
    return (
      <Results
        {...outcome}
        dailyGoal={dailyGoal}
        saveStatus={saveStatus}
        onRetrySave={() => syncPending(userId)}
        onHome={() => { closeScreen(); go('home'); }}
        onAgain={lastRun.current && !outcome.mock ? () => { setOutcome(null); setScreen(null); lastRun.current(); } : null}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-bg md:flex">
      {/* desktop rail */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 h-dvh sticky top-0 p-4 border-r border-line">
        <div className="flex items-center gap-2.5 px-2 py-3 mb-4">
          <img src="/logo.png" alt="" className="w-9 h-9 rounded-xl object-cover" />
          <span className="font-black text-lg tracking-tight">MELE Reviewer</span>
        </div>
        <nav className="flex flex-col gap-1">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => go(t.id)} className={cx('flex items-center gap-3 px-3.5 py-3 rounded-2xl font-extrabold text-sm transition', tab === t.id ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-soft hover:text-ink')}>
              <t.icon className="w-5 h-5" /> {t.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto p-3 rounded-2xl bg-fire-soft text-fire font-black flex items-center gap-2 text-sm">
          <Flame className={cx('w-5 h-5', streak.activeToday && 'fill-current anim-flame')} /> {streak.current}-day streak
        </div>
      </aside>

      {/* keeps scrolled content from running under the phone status bar */}
      <div className="fixed top-0 inset-x-0 z-20 bg-bg" style={{ height: 'var(--safe-t)' }} />

      <main className="flex-1 min-w-0">
        <div className="max-w-2xl md:max-w-4xl mx-auto px-4 md:px-8 pt-[max(calc(var(--safe-t)+8px),20px)] pb-28 md:pb-12">
          {pendingCount > 0 && (
            <button type="button" onClick={() => syncPending(userId)} disabled={saveStatus === 'saving'} className="mb-4 w-full flex items-center justify-center gap-2 text-xs font-extrabold px-3 py-2 rounded-2xl bg-gold-soft text-gold disabled:opacity-70">
              {saveStatus === 'saving' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CloudOff className="w-3.5 h-3.5" />}
              {pendingCount} session{pendingCount > 1 ? 's' : ''} not synced · Tap to retry
            </button>
          )}
          {!stats ? (
            <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-40" />)}</div>
          ) : (
            <div key={tab} className="anim-fade">
              {tab === 'home' && <Home surname={user.user_metadata?.last_name} stats={stats} srs={srs} dailyGoal={dailyGoal} onEditGoal={() => go('you')} savedMock={savedMock} actions={actions} go={go} />}
              {tab === 'practice' && <Practice srs={srs} filterData={filterData} savedMock={savedMock} actions={actions} prefill={prefill} />}
              {tab === 'stats' && <Stats stats={stats} userId={userId} />}
              {tab === 'saved' && <Saved userId={userId} actions={actions} />}
              {tab === 'you' && <You user={user} stats={stats} dailyGoal={dailyGoal} onChangeGoal={changeGoal} dark={dark} onToggleDark={toggleDark} pendingCount={pendingCount} onSync={() => syncPending(userId)} onSignOut={() => supabase.auth.signOut()} />}
            </div>
          )}
        </div>
      </main>

      {/* mobile tab bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-card/95 backdrop-blur border-t border-line pb-nav">
        <div className="grid grid-cols-5 px-2 pt-1.5 pb-1.5">
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button key={t.id} type="button" onClick={() => go(t.id)} className={cx('flex flex-col items-center gap-0.5 py-1.5 rounded-2xl transition active:scale-90', on ? 'text-brand' : 'text-muted')}>
                <span className={cx('px-4 py-1 rounded-full transition-colors', on && 'bg-brand-soft')}>
                  <t.icon className={cx('w-[22px] h-[22px]', on && 'stroke-[2.6]')} />
                </span>
                <span className="text-[10px] font-extrabold">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {starting && (
        <div className="fixed inset-0 z-50 bg-bg/70 backdrop-blur-sm flex items-center justify-center anim-fade">
          <div className="px-5 py-3 rounded-2xl bg-card border border-line shadow-xl flex items-center gap-3 font-extrabold text-sm">
            <LoaderCircle className="w-5 h-5 animate-spin text-brand" /> Loading questions…
          </div>
        </div>
      )}

      <Sheet
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Discard this mock exam?"
        footer={
          <div className="flex gap-2">
            <Btn variant="soft" className="flex-1" onClick={() => setConfirmDiscard(false)}>Keep it</Btn>
            <Btn variant="danger" className="flex-1" onClick={() => { clearMock(userId); setMockState(null); setConfirmDiscard(false); }}>Discard</Btn>
          </div>
        }
      >
        <p className="text-sm text-muted">Your answers so far will not be saved.</p>
      </Sheet>
    </div>
  );
}
