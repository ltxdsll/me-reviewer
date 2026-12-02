// Dev-only fake backend so the interface can be previewed without logging in.
// Used ONLY when running `npm run dev` with ?demo in the URL. Never included in production builds.
const day = (n) => new Date(Date.now() + 8 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);

const BANK = [
  ['PIPE', 'Problem Solving', 'Rankine Cycle', 'A steam power plant operates on a Rankine cycle. Boiler pressure is 4 MPa, condenser pressure is 10 kPa. What is the approximate cycle efficiency for saturated steam at the turbine inlet?', ['32.5%', '28.1%', '36.7%', '41.2%'], 'A', 'Efficiency = net work / heat added. Using steam tables: h1 = 2801 kJ/kg, h2 = 1917 kJ/kg, h3 = 192 kJ/kg, so w_net ≈ 877 and q_in ≈ 2613 ⇒ 33.6%, closest to 32.5%.'],
  ['PIPE', 'Elements', 'Boilers', 'Which of the following is NOT a function of a boiler economizer?', ['Preheat feedwater', 'Recover flue gas heat', 'Superheat the steam', 'Improve overall plant efficiency'], 'C', 'The economizer heats feedwater using flue gas. Superheating is done by the superheater.'],
  ['PIPE', 'Elements', 'Turbines', 'A reaction turbine differs from an impulse turbine because pressure drop occurs in:', ['Nozzles only', 'Moving blades and nozzles', 'Moving blades only', 'The condenser'], 'B', null],
  ['MDSP', 'Problem Solving', 'Shafts', 'A solid shaft transmits 50 kW at 600 rpm. Allowable shear stress is 40 MPa. Determine the minimum diameter.', ['38 mm', '42 mm', '47 mm', '52 mm'], 'C', 'T = P/ω = 795.8 N·m; d = (16T/πτ)^(1/3) ≈ 46.6 mm.'],
  ['MDSP', 'Elements', 'Materials', 'Which heat treatment process is used to soften steel and relieve internal stresses?', ['Quenching', 'Annealing', 'Case hardening', 'Nitriding'], 'B', 'Annealing slowly cools steel from high temperature, softening it and relieving stress.'],
  ['MESL', 'Problem Solving', 'Calculus', 'Find the derivative of y = x² ln x.', ['2x ln x + x', 'x ln x', '2x + 1/x', 'x² / x'], 'A', 'Product rule: 2x·ln x + x²·(1/x) = 2x ln x + x.'],
  ['MESL', 'Elements', 'Trigonometry', 'sin²θ + cos²θ equals:', ['0', '1', '2', 'tan θ'], 'B', null],
  ['PIPE', 'Problem Solving', 'Pumps', 'A pump delivers 0.05 m³/s against a head of 30 m. Water is the fluid. Find the water power.', ['12.6 kW', '14.7 kW', '16.2 kW', '18.4 kW'], 'B', 'P = ρgQH = 1000·9.81·0.05·30 = 14.7 kW.'],
];
const questions = Array.from({ length: 40 }, (_, i) => {
  const [subject, type, topic, text, opts, ans, explanation] = BANK[i % BANK.length];
  return {
    id: i + 1, subject, question_type: type, topic, set_name: `Set ${1 + (i % 6)}`,
    question_text: i >= BANK.length ? `${text} (variant ${Math.floor(i / BANK.length)})` : text,
    option_a: opts[0], option_b: opts[1], option_c: opts[2], option_d: opts[3], correct_answer: ans,
    explanation, explanation_source: explanation ? 'ai' : null,
    choice_notes: explanation ? { A: 'Check the steam-table values again.', B: 'Close — a common slip.', C: 'Not what the definition says.', D: 'Off by a wide margin.' } : null,
  };
});

const history = {};
[0, 1, 2, 3, 4, 6, 7, 8, 9, 11].forEach((n, i) => { history[day(n)] = [38, 55, 12, 74, 25, 41, 9, 62, 30, 18][i]; });
const sub = (c, t, topics) => ({ correct: c, total: t, types: { 'Problem Solving': { correct: Math.round(c * 0.4), total: Math.round(t * 0.45) }, Elements: { correct: Math.round(c * 0.6), total: Math.round(t * 0.55) } }, topics });
const statsData = {
  totalQuizzes: 31, totalQuestions: 412, correctAnswers: 281, totalTimeSpent: 412 * 62, history,
  subjects: {
    PIPE: sub(160, 210, { 'Rankine Cycle': { correct: 22, total: 40 }, Boilers: { correct: 40, total: 46 }, Turbines: { correct: 31, total: 50 }, Pumps: { correct: 12, total: 30 } }),
    MDSP: sub(70, 112, { Shafts: { correct: 18, total: 40 }, Materials: { correct: 33, total: 44 }, Gears: { correct: 9, total: 28 } }),
    MESL: sub(51, 90, { Calculus: { correct: 26, total: 50 }, Trigonometry: { correct: 25, total: 40 } }),
  },
};

const tables = {
  user_stats: { stats_data: statsData },
  unique_filters: ['PIPE', 'MDSP', 'MESL'].flatMap((s) => [1, 2, 3, 4, 5, 6].flatMap((n) => ['Problem Solving', 'Elements'].map((t) => ({ subject: s, set_name: `Set ${n}`, question_type: t, item_count: 20 })))),
  study_history: [
    { id: 1, created_at: new Date().toISOString(), mode: 'review', score: 8, total: 10, details: [{ q: 'Which of the following is NOT a function of a boiler economizer?', userAnswer: 'Preheat feedwater', correctText: 'Superheat the steam', isCorrect: false, subject: 'PIPE' }, { q: 'sin²θ + cos²θ equals:', userAnswer: '1', correctText: '1', isCorrect: true, subject: 'MESL' }] },
    { id: 2, created_at: new Date(Date.now() - 86400e3).toISOString(), mode: 'mock', score: 31, total: 50, details: [{ q: 'Mock item', userAnswer: 'x', correctText: 'y', isCorrect: true, subject: 'MDSP' }] },
    { id: 3, created_at: new Date(Date.now() - 2 * 86400e3).toISOString(), mode: 'due', score: 12, total: 30, details: [] },
  ],
  saved_items: [
    { id: 1, question_id: 4, subject: 'MDSP', question_text: questions[3].question_text, correct_text: '47 mm' },
    { id: 2, question_id: 1, subject: 'PIPE', question_text: questions[0].question_text, correct_text: '32.5%' },
  ],
};

function builder(table) {
  const st = { table, inIds: null };
  const b = {
    select: () => b, eq: () => b, order: () => b, limit: () => b, insert: () => Promise.resolve({ error: null }),
    delete: () => b, in: (_c, ids) => { st.inIds = ids; return b; },
    maybeSingle: () => Promise.resolve({ data: tables[table], error: null }),
    then: (res, rej) => {
      let data = table === 'questions' ? questions.filter((q) => !st.inIds || st.inIds.includes(q.id)) : tables[table];
      return Promise.resolve({ data, error: null, count: questions.length }).then(res, rej);
    },
  };
  return b;
}

const user = { id: 'demo-user', email: 'demo@example.com', user_metadata: { first_name: 'Juan', last_name: 'Dela Cruz', daily_goal: 50 } };
const session = { user };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const demoClient = {
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => {}, signInWithPassword: async () => ({ error: null }),
    updateUser: async () => ({ error: null }), resetPasswordForEmail: async () => ({ error: null }),
  },
  from: builder,
  rpc: async (name, args = {}) => {
    await sleep(150);
    if (name === 'get_srs_summary') return { data: ['PIPE', 'MDSP', 'MESL'].map((s, i) => ({ subject: s, bank_total: 400 - i * 60, seen: 210 - i * 50, due_now: [24, 9, 0][i], due_tomorrow: 6 })), error: null };
    if (name === 'get_random_questions') return { data: questions.filter((q) => q.subject === args.p_subject).slice(0, Math.min(args.p_limit || 10, 30)), error: null };
    if (name === 'get_due_questions') return { data: questions.filter((q) => q.subject === args.p_subject).slice(0, 12), error: null };
    if (name === 'record_quiz_session') return { data: statsData, error: null };
    return { data: null, error: null };
  },
};
