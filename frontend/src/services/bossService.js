import { apiFetch } from "./api";

export const fetchJourney = (tenseId) =>
  apiFetch(`/api/tenses/${encodeURIComponent(tenseId)}/journey`);

export const fetchBoss = (bossId) =>
  apiFetch(`/api/bosses/${encodeURIComponent(bossId)}`);

export const startBossAttempt = (bossId) =>
  apiFetch(`/api/bosses/${encodeURIComponent(bossId)}/attempts`, { method: "POST" });
