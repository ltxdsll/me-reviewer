import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import { LogOut, Moon, Sun, Menu, X, Eye, EyeOff, CloudOff, RefreshCw } from 'lucide-react';
import { formatQuestion } from './lib/questions';
import { flushPending, getPending, queueSession } from './lib/quizSync';
import { MOCK_LENGTHS } from './lib/exam';
import { clearMock, loadMock, newMockState } from './lib/mockExam';

const SUBJECTS = ['PIPE', 'MDSP', 'MESL'];

function normalizeStats(raw) {
  const s = { totalQuizzes: 0, totalQuestions: 0, correctAnswers: 0, totalTimeSpent: 0, history: {}, ...(raw || {}) };
  s.history = s.history || {};
  s.subjects = s.subjects || {};
  SUBJECTS.forEach(subj => {
    if (!s.subjects[subj]) s.subjects[subj] = { correct: 0, total: 0, types: {}, topics: {} };
  });
  Object.values(s.subjects).forEach(subj => {
    if (!subj.types) subj.types = {};
    if (!subj.topics) subj.topics = {};
  });
  return s;
}

import Dashboard from './components/Dashboard';
import Analytics from './components/Analytics';
import StudyHistory from './components/StudyHistory';
import SavedItems from './components/SavedItems';
import Settings from './components/Settings';
import QuizActive from './components/QuizActive';
import QuizResults from './components/QuizResults';
import FlashcardMode from './components/FlashcardMode';
import MockExam from './components/MockExam';

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  
  const [view, setView] = useState('dashboard');
  const [activeTab, setActiveTab] = useState('Dashboard'); 
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const [stats, setStats] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [quizResults, setQuizResults] = useState([]);
  const [quizScore, setQuizScore] = useState(0);
  // Which kind of session is running: 'review' | 'due' | 'mock'
  const [quizMode, setQuizMode] = useState('review');
  const [mockState, setMockState] = useState(null);
  const [mockInfo, setMockInfo] = useState(null);
  const [srsSummary, setSrsSummary] = useState(null);

  const [filterData, setFilterData] = useState([]);

  // 'idle' | 'saving' | 'saved' | 'pending' (could not reach the server yet)
  const [saveStatus, setSaveStatus] = useState('idle');
  const [pendingCount, setPendingCount] = useState(0);

  const syncPending = useCallback(async (userId) => {
    if (!userId || getPending(userId).length === 0) {
      setPendingCount(0);
      return;
    }
    setSaveStatus('saving');
    const { stats: serverStats, remaining } = await flushPending(userId);
    if (serverStats) setStats(normalizeStats(serverStats));
    setPendingCount(remaining);
    setSaveStatus(remaining ? 'pending' : 'saved');
    loadSrsSummary();
  }, []);

  // Per-subject bank size, items seen, and reviews due (spaced repetition).
  const loadSrsSummary = async () => {
    const { data, error } = await supabase.rpc('get_srs_summary');
    if (error) console.error('Error loading review summary:', error);
    else setSrsSummary(data || []);
  };

  // Retry unsynced quizzes as soon as the device is back online.
  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    const onOnline = () => syncPending(userId);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [userId, syncPending]);

  useEffect(() => {
    if (localStorage.getItem('theme') === 'dark') {
      setIsDarkMode(true);
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    supabase.auth.getSession().then(({ data: { session } }) => handleSessionCheck(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => handleSessionCheck(session));
    return () => subscription.unsubscribe();
  }, []);

  const handleSessionCheck = async (session) => {
    setSession(session);
    if (session) {
      if (!session.user.user_metadata?.last_name) {
        setNeedsProfile(true);
      } else {
        setNeedsProfile(false);
        await loadUserStats(session.user.id);
        fetchFilters();
        loadSrsSummary();
        syncPending(session.user.id);
      }
    }
    setAuthLoading(false);
  };

  const toggleTheme = () => {
    if (isDarkMode) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      setIsDarkMode(false);
    } else {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      setIsDarkMode(true);
    }
  };

  const loadUserStats = async (userId) => {
    try {
      const { data } = await supabase.from('user_stats').select('stats_data').eq('user_id', userId).maybeSingle();
      setStats(normalizeStats(data?.stats_data));
    } catch (err) {
      console.error("Error fetching stats:", err);
    }
  };

  const fetchFilters = async () => {
    const { data, error } = await supabase.from('unique_filters').select('*');
    if (error) console.error("Error fetching filters:", error);
    if (data) setFilterData(data);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) alert(error.message);
    else alert("Password reset link sent to your email!");
    setIsForgotPassword(false);
  };

  const handleProfileComplete = async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: newPassword, data: { first_name: firstName, last_name: lastName }});
    if (error) alert(error.message);
    else {
      setNeedsProfile(false);
      await loadUserStats(session.user.id);
      fetchFilters();
    }
  };

  const fetchFormattedQuestions = async (selectedSubject, selectedSets, selectedTypes, limit) => {
    const { data, error } = await supabase.rpc('get_random_questions', {
      p_subject: selectedSubject,
      p_sets: selectedSets && selectedSets.length > 0 ? selectedSets : null,
      p_types: selectedTypes && selectedTypes.length > 0 ? selectedTypes : null,
      p_limit: limit
    });

    if (error) throw error;
    if (!data || data.length === 0) return null;

    return data.map(formatQuestion);
  };

  const startQuiz = async (selectedSubject, selectedSets, selectedTypes, limit) => {
    try {
      const formatted = await fetchFormattedQuestions(selectedSubject, selectedSets, selectedTypes, limit);
      if (!formatted) return alert("No questions found for these specific filters.");
      setQuestions(formatted);
      setQuizMode('review');
      setView('quiz');
    } catch (error) {
      alert("Error generating quiz: " + error.message);
    }
  };

  // Flashcards don't log history or stats, but do update the review schedule.
  const startFlashcards = async (selectedSubject, selectedSets, selectedTypes, limit) => {
    try {
      const formatted = await fetchFormattedQuestions(selectedSubject, selectedSets, selectedTypes, limit);
      if (!formatted) return alert("No questions found for these specific filters.");
      setQuestions(formatted);
      setView('flashcards');
    } catch (error) {
      alert("Error generating flashcards: " + error.message);
    }
  };

  // Spaced repetition: questions whose review date has arrived, most overdue first.
  const startDueReview = async (selectedSubject, limit) => {
    try {
      const { data, error } = await supabase.rpc('get_due_questions', { p_subject: selectedSubject, p_limit: limit });
      if (error) throw error;
      if (!data || data.length === 0) return alert(`Nothing due for ${selectedSubject} right now. Nice work!`);
      setQuestions(data.map(formatQuestion));
      setQuizMode('due');
      setView('quiz');
    } catch (error) {
      alert('Error loading due reviews: ' + error.message);
    }
  };

  const startMockExam = async (selectedSubject, lengthId) => {
    const length = MOCK_LENGTHS.find(l => l.id === lengthId) || MOCK_LENGTHS[0];
    try {
      const formatted = await fetchFormattedQuestions(selectedSubject, null, null, length.items);
      if (!formatted) return alert(`No ${selectedSubject} questions available yet.`);
      const state = newMockState({ subject: selectedSubject, lengthId: length.id, questions: formatted, minutes: length.minutes });
      setMockState(state);
      setView('mock');
    } catch (error) {
      alert('Error starting mock exam: ' + error.message);
    }
  };

  const resumeMockExam = () => {
    const saved = loadMock(session.user.id);
    if (saved) {
      setMockState(saved);
      setView('mock');
    }
  };

  const discardMockExam = () => {
    if (!window.confirm('Discard this mock exam? Your answers so far will not be saved.')) return;
    clearMock(session.user.id);
    setMockState(null);
  };

  const handleMockSubmit = async (state, { timedOut }) => {
    const usedSec = Math.min(Date.now(), state.endsAt) - state.startedAt;
    const perItem = Math.round(usedSec / 1000 / state.questions.length);
    const results = state.questions.map((question, i) => {
      const key = state.answers[i];
      const choice = question.choices.find(c => c.key === key);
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
    const score = results.filter(r => r.isCorrect).length;
    setMockInfo({
      subject: state.subject,
      timeUsedSec: Math.round(usedSec / 1000),
      timedOut,
      unanswered: results.filter(r => r.skipped).length,
    });
    clearMock(session.user.id);
    setMockState(null);
    setQuizMode('mock');
    await handleQuizComplete(results, score, 'mock');
  };

  // Stats are now computed on the server (record_quiz_session), together with the
  // history entry, in one transaction. The quiz is queued on this device first so it
  // survives a failed request, a closed tab, or a dead phone signal.
  const handleQuizComplete = async (finalResults, finalScore, modeOverride) => {
    const userId = session.user.id;
    const mode = modeOverride || quizMode;
    if (mode !== 'mock') setMockInfo(null);
    queueSession(userId, {
      p_mode: mode,
      p_session_id: crypto.randomUUID(),
      p_score: finalScore,
      p_total: finalResults.length,
      p_time_spent: Math.round(finalResults.reduce((acc, r) => acc + (r.timeSpent || 0), 0)),
      p_details: finalResults.map(r => ({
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

    setQuizResults(finalResults);
    setQuizScore(finalScore);
    setView('results');
    await syncPending(userId);
  };

  const handleChangeDailyGoal = async (goal) => {
    const { error } = await supabase.auth.updateUser({ data: { daily_goal: goal } });
    if (error) alert("Couldn't save your daily goal: " + error.message);
  };

  if (authLoading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="animate-spin h-12 w-12 border-b-2 border-blue-600 rounded-full"></div></div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans p-4">
        <div className="p-10 bg-white rounded-2xl shadow-sm border border-slate-200 w-full max-w-md relative">
          <h2 className="text-3xl font-black mb-6 text-center text-slate-800 tracking-tight">MELE Reviewer</h2>
          {!isForgotPassword ? (
            <>
              <p className="text-center text-slate-500 mb-6 text-sm">Authorized Access Only</p>
              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required className="p-3 rounded-lg border border-slate-300 outline-none" />
                <div className="relative">
                  <input type={showPassword ? 'text' : 'password'} placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required className="p-3 rounded-lg border border-slate-300 outline-none w-full pr-10" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600">{showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}</button>
                </div>
                <div className="text-right">
                  <button type="button" onClick={() => setIsForgotPassword(true)} className="text-sm text-blue-600 hover:underline">Forgot password?</button>
                </div>
                <button type="submit" className="p-3 bg-slate-900 text-white rounded-lg font-bold hover:bg-slate-800 transition">Login</button>
              </form>
            </>
          ) : (
            <>
              <p className="text-center text-slate-500 mb-6 text-sm">Enter your email to receive a reset link.</p>
              <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
                <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required className="p-3 rounded-lg border border-slate-300 outline-none" />
                <button type="submit" className="p-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition">Send Reset Link</button>
                <button type="button" onClick={() => setIsForgotPassword(false)} className="text-sm text-slate-500 hover:underline mt-2">Back to Login</button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  if (needsProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans p-4">
        <div className="p-10 bg-white rounded-2xl shadow-sm border border-slate-200 w-full max-w-md">
          <h2 className="text-2xl font-bold mb-2 text-center text-slate-800">Welcome!</h2>
          <p className="text-center text-slate-500 mb-6 text-sm">Please complete your profile and set a new password to continue.</p>
          <form onSubmit={handleProfileComplete} className="flex flex-col gap-4">
            <input type="text" placeholder="First Name" value={firstName} onChange={e => setFirstName(e.target.value)} required className="p-3 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-blue-500" />
            <input type="text" placeholder="Last Name (e.g. Dela Cruz)" value={lastName} onChange={e => setLastName(e.target.value)} required className="p-3 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-blue-500" />
            <div className="relative">
              <input type={showPassword ? 'text' : 'password'} placeholder="New Personal Password (min. 6 chars)" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={6} className="p-3 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-blue-500 w-full pr-10" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600">{showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}</button>
            </div>
            <button type="submit" className="p-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition mt-2">Save & Enter Dashboard</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex transition-colors duration-300">
      
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex backdrop-blur-sm transition-all" onClick={() => setIsSidebarOpen(false)}>
          <div className="w-72 h-full bg-white dark:bg-slate-900 p-6 flex flex-col shadow-2xl animate-in slide-in-from-left-8 duration-300" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-10">
              <div className="flex items-center space-x-2 text-blue-700 dark:text-blue-500 font-black text-2xl tracking-tight"><span>MELE Reviewer</span></div>
              <button onClick={() => setIsSidebarOpen(false)} className="text-slate-500 dark:text-slate-400 p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition"><X className="w-6 h-6"/></button>
            </div>
            <div className="flex flex-col gap-2 flex-grow">
              {['Dashboard', 'Analytics', 'Study History', 'Saved Items', 'Settings'].map(tab => (
                <button key={tab} onClick={() => { setActiveTab(tab); setView('dashboard'); setIsSidebarOpen(false); }} className={`text-left p-3.5 rounded-xl font-bold transition-all ${activeTab === tab ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 scale-[1.02]' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                  {tab}
                </button>
              ))}
            </div>
            <button onClick={() => supabase.auth.signOut()} className="flex items-center space-x-3 text-slate-500 dark:text-slate-400 hover:text-red-500 font-bold transition p-3 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl">
              <LogOut className="w-5 h-5" /><span>Logout</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col h-screen overflow-hidden relative">
        <div className="h-16 flex items-center justify-between px-6 md:px-10 shrink-0">
          <button onClick={() => setIsSidebarOpen(true)} className="p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition flex items-center gap-2 font-bold"><Menu className="w-7 h-7" /></button>
          {pendingCount > 0 && (
            <button
              onClick={() => syncPending(session.user.id)}
              disabled={saveStatus === 'saving'}
              className="ml-auto mr-3 flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition disabled:opacity-60"
              title="These quizzes are saved on this device and will upload automatically"
            >
              {saveStatus === 'saving' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CloudOff className="w-3.5 h-3.5" />}
              {pendingCount} quiz{pendingCount > 1 ? 'zes' : ''} not synced · Retry
            </button>
          )}
          <button onClick={toggleTheme} className={`p-2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition ${pendingCount > 0 ? '' : 'ml-auto'}`}>
            {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 md:px-10 md:pb-10 pt-0 relative flex flex-col">
          {view === 'dashboard' && activeTab === 'Dashboard' && (
            <Dashboard
              stats={stats}
              filterData={filterData}
              onStartQuiz={startQuiz}
              onStartDueReview={startDueReview}
              onStartFlashcards={startFlashcards}
              onStartMockExam={startMockExam}
              savedMock={loadMock(session.user.id)}
              onResumeMock={resumeMockExam}
              onDiscardMock={discardMockExam}
              srsSummary={srsSummary}
              dailyGoal={Number(session.user.user_metadata?.daily_goal) || 50}
              onChangeDailyGoal={handleChangeDailyGoal}
              surname={session.user.user_metadata?.last_name || ''}
            />
          )}
          {view === 'dashboard' && activeTab === 'Analytics' && <Analytics stats={stats} />}
          {view === 'dashboard' && activeTab === 'Study History' && <StudyHistory userId={session.user.id} />}
          {view === 'dashboard' && activeTab === 'Saved Items' && <SavedItems userId={session.user.id} />}
          {view === 'dashboard' && activeTab === 'Settings' && <Settings />}
          
          {view === 'quiz' && questions.length > 0 && <QuizActive questions={questions} onComplete={handleQuizComplete} />}
          {view === 'flashcards' && questions.length > 0 && <FlashcardMode questions={questions} onExit={() => { setView('dashboard'); loadSrsSummary(); }} />}
          {view === 'mock' && mockState && (
            <MockExam
              key={mockState.startedAt}
              userId={session.user.id}
              initialState={mockState}
              onSubmit={handleMockSubmit}
              onExit={() => { setMockState(null); setView('dashboard'); }}
            />
          )}
          {view === 'results' && (
            <QuizResults
              results={quizResults}
              score={quizScore}
              saveStatus={saveStatus}
              onRetrySave={() => syncPending(session.user.id)}
              onBack={() => setView('dashboard')}
              mock={mockInfo}
            />
          )}
        </div>
      </div>
    </div>
  );
}