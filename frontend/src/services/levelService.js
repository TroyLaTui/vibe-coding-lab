import { apiFetch } from "./api";

/* ============================================================
   Level service — gọi backend THẬT (mount tại /api/levels, requireAuth).
   Routes (src/routes/levelRoutes.ts):
     GET  /api/levels/              → { levels }
     POST /api/levels/:id/attempts  → lượt làm bài (xem attemptService)
   ============================================================ */

/** Danh sách level + tiến độ (isUnlocked, starsEarned do backend tính). */
export async function fetchAllLevels() {
  return apiFetch("/api/levels/");
}

/** Danh sách Thì (GET /api/tenses) → { tenses: [{id, code, name, order}] }. */
export async function fetchAllTenses() {
  return apiFetch("/api/tenses/");
}

/** Level của một Thì (GET /api/tenses/:tenseId/levels) → { levels }. */
export async function fetchLevelsByTense(tenseId) {
  return apiFetch(`/api/tenses/${tenseId}/levels`);
}

/** What the introduction shows before the clock starts. */
export const fetchLevelIntro = (levelId) => apiFetch(`/api/levels/${encodeURIComponent(levelId)}/intro`);

/** Resumes the open attempt. `restart` closes it and begins a new one; history is kept. */
export const startLevelAttempt = (levelId, restart = false) =>
  apiFetch(`/api/levels/${encodeURIComponent(levelId)}/attempts`, { method: "POST", ...(restart ? { body: { restart } } : {}) });

export const fetchCompletedLevelAttempts = (tenseId) =>
  apiFetch(`/api/levels/attempts/completed/${encodeURIComponent(tenseId)}`);
