/* Answers typed on this device that the server has not acknowledged yet.
   The server copy is authoritative; this only survives a reload or lost network. */
export const OUTBOX_PREFIX = "vibe.answer-outbox.v1:";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const storage = () => { try { return globalThis.localStorage; } catch { return null; } };
const scope = (userId, kind, attemptId) => OUTBOX_PREFIX + [userId, kind, attemptId].map(encodeURIComponent).join(":") + ":";
const keys = (s) => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((key) => key?.startsWith(OUTBOX_PREFIX));

/** With a user id, keeps that learner's own unsent answers and drops everybody else's. */
export function clearOutbox(keepUserId = null, s = storage()) {
  try {
    const own = keepUserId && OUTBOX_PREFIX + encodeURIComponent(keepUserId) + ":";
    if (s) keys(s).filter((key) => !own || !key.startsWith(own)).forEach((key) => s.removeItem(key));
  } catch { /* Storage unavailable. */ }
}

export function createOutbox(userId, kind, attemptId, s = storage(), now = Date.now) {
  const prefix = scope(userId, kind, attemptId);
  return {
    read() {
      const items = new Map();
      try {
        for (const key of s ? keys(s).filter((item) => item.startsWith(prefix)) : []) {
          try {
            const item = JSON.parse(s.getItem(key));
            if (Number.isInteger(item.base) && now() - item.at < MAX_AGE) items.set(decodeURIComponent(key.slice(prefix.length)), item);
            else s.removeItem(key);
          } catch { s.removeItem(key); }
        }
      } catch { /* Storage unavailable. */ }
      return items;
    },
    /** False when the browser refuses to store: the learner is then told not to close the page. */
    write(questionId, item) {
      try {
        if (!s) return false;
        s.setItem(prefix + encodeURIComponent(questionId), JSON.stringify({ ...item, at: now() }));
        return true;
      } catch { return false; }
    },
    remove(questionId) { try { s?.removeItem(prefix + encodeURIComponent(questionId)); } catch { /* Best effort. */ } },
    clear() { try { if (s) keys(s).filter((key) => key.startsWith(prefix)).forEach((key) => s.removeItem(key)); } catch { /* Best effort. */ } },
  };
}
