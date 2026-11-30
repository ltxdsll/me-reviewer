// An in-progress mock exam is kept on this device, so a refresh, a closed tab or a
// dead battery doesn't throw away hours of work. The timer keeps running while away,
// just like the real exam.

const keyFor = (userId) => `mockExam:${userId}`;

export function loadMock(userId) {
  try {
    const state = JSON.parse(localStorage.getItem(keyFor(userId)));
    if (!state || !Array.isArray(state.questions) || !state.questions.length) return null;
    return state;
  } catch {
    return null;
  }
}

export function saveMock(userId, state) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(state));
  } catch (err) {
    console.error('Could not save mock exam progress on this device:', err);
  }
}

export function clearMock(userId) {
  localStorage.removeItem(keyFor(userId));
}

export function newMockState({ subject, lengthId, questions, minutes }) {
  const now = Date.now();
  return {
    subject,
    lengthId,
    questions,
    answers: {}, // index -> choice key ('A'..'D')
    flags: [], // indexes flagged for review
    current: 0,
    startedAt: now,
    endsAt: now + minutes * 60 * 1000,
  };
}
