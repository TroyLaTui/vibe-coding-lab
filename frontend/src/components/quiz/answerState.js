/* Pure rules shared by the question components, the attempt session and the tests.
   They mirror the server, which always has the last word. */
const inRange = (value, length) => Number.isInteger(value) && value >= 0 && value < length;

/** Number of separate choices one question needs (pairs, blanks) or 1. */
export function slotCount({ type, payload = {} }) {
  if (type === "MATCHING") return payload.left?.length ?? 0;
  if (type === "CLOZE") return Math.max(0, (payload.segments?.length ?? 0) - 1);
  return 1;
}

export function slots(question, answer) {
  const length = slotCount(question);
  return Array.from({ length }, (_, i) => (Array.isArray(answer) ? answer[i] ?? null : null));
}

/** Something has been entered, even if the question is not finished yet. */
export function hasAnswer(answer) {
  if (Array.isArray(answer)) return answer.some((value) => value !== null);
  return typeof answer === "string" ? answer.trim() !== "" : answer !== null && answer !== undefined;
}

/** The answer can be confirmed: every part is filled in. */
export function isComplete(question, answer) {
  const { type, payload = {} } = question;
  switch (type) {
    case "MULTIPLE_CHOICE": return inRange(answer, payload.options?.length ?? 0);
    case "FILL_BLANK": return typeof answer === "string" && answer.trim() !== "" && answer.length <= 200;
    case "TRUE_FALSE_NOT_GIVEN": return ["TRUE", "FALSE", "NOT_GIVEN"].includes(answer);
    case "MATCHING": return Array.isArray(answer) && answer.length === slotCount(question) && answer.every((n) => inRange(n, payload.right?.length ?? 0));
    case "CLOZE": return Array.isArray(answer) && answer.length === slotCount(question) && answer.every((n) => inRange(n, payload.bank?.length ?? 0));
    default: return false;
  }
}

/** Old question sets offer fewer words than sentences, so there a word may be used again. */
export const reusesWords = ({ payload = {} }) => (payload.right?.length ?? 0) < (payload.left?.length ?? 0);

/** Puts `choice` in one place. A single-use word leaves the place it had before. */
export function place(answer, index, choice, reusable = false) {
  return answer.map((value, i) => (i === index ? choice : !reusable && choice !== null && value === choice ? null : value));
}

export const emptyIfBlank = (answer) => (Array.isArray(answer) && answer.every((value) => value === null) ? null : answer);
export const sameAnswer = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Stable per question, so a word never jumps after a reload. */
export function stableOrder(seed, length) {
  let state = [...String(seed)].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const pad = (value) => String(value).padStart(2, "0");
export function formatClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours ? `${hours}:` : ""}${pad(minutes)}:${pad(seconds % 60)}`;
}
