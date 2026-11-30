import { supabase } from '../supabaseClient';

// Finished quizzes are written to this device first, then sent to Supabase.
// If sending fails (weak signal, offline, expired login), they stay queued and are
// retried later, so a finished quiz is never silently lost.

const keyFor = (userId) => `pendingQuizSessions:${userId}`;

export function getPending(userId) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(userId))) || [];
  } catch {
    return [];
  }
}

function setPending(userId, list) {
  if (list.length) localStorage.setItem(keyFor(userId), JSON.stringify(list));
  else localStorage.removeItem(keyFor(userId));
}

export function queueSession(userId, payload) {
  setPending(userId, [...getPending(userId).filter((p) => p.p_session_id !== payload.p_session_id), payload]);
}

// Errors where retrying later can help: no response at all, expired login,
// permission (session not ready yet), timeouts, or server-side hiccups.
function isRetryable(error) {
  if (!error?.code) return true;
  return error.code.startsWith('PGRST3') || ['42501', '57014', '40001', '40P01', '53300'].includes(error.code);
}

let flushing = null;

// Sends every queued quiz, oldest first. Returns { stats, remaining }.
// `stats` is the newest stats object returned by the server (or null).
export function flushPending(userId) {
  if (flushing) return flushing;
  flushing = (async () => {
    let stats = null;
    for (const payload of getPending(userId)) {
      const { data, error } = await supabase.rpc('record_quiz_session', payload);
      if (error) {
        if (isRetryable(error)) break;
        // The server rejected this quiz as invalid; retrying will never work.
        console.error('Dropping quiz that the server rejected:', error, payload);
      } else {
        stats = data;
      }
      setPending(userId, getPending(userId).filter((p) => p.p_session_id !== payload.p_session_id));
    }
    return { stats, remaining: getPending(userId).length };
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
