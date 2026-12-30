import { apiFetch } from "./api";

/* Every attempt (Level, Boss, teacher assignment) uses the same endpoints. */
const path = (kind, id, action = "") =>
  `/api/attempts/${encodeURIComponent(kind)}/${encodeURIComponent(id)}${action && `/${action}`}`;

export const fetchAttempt = (kind, id) => apiFetch(path(kind, id));
export const saveDraft = (kind, id, body, keepalive = false) => apiFetch(path(kind, id, "draft"), { method: "PUT", body, keepalive });
export const confirmAnswer = (kind, id, body) => apiFetch(path(kind, id, "confirm"), { method: "POST", body });
// A Level may be handed in with questions still open; saying so keeps that deliberate.
export const submitAttempt = (kind, id) => apiFetch(path(kind, id, "submit"), { method: "POST", ...(kind === "level" ? { body: { allowBlank: true } } : {}) });
export const recordFocus = (kind, id, body) => apiFetch(path(kind, id, "events"), { method: "POST", body, keepalive: true });
