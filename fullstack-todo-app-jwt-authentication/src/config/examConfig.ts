/**
 * Exam defaults live here and nowhere else.
 * A Boss can override the duration in boss_checkpoints.duration_minutes; teacher exams
 * store their own duration. Changing a value never touches attempts already started.
 */
export const EXAM_MINUTES = { min: 1, max: 180 } as const;
const FALLBACK_BOSS_MINUTES = 15;

export function defaultBossMinutes(raw = process.env.BOSS_DURATION_MINUTES): number {
  const minutes = Number(raw);
  return Number.isInteger(minutes) && minutes >= EXAM_MINUTES.min && minutes <= EXAM_MINUTES.max
    ? minutes : FALLBACK_BOSS_MINUTES;
}

export const deadlineFrom = (startedAt: Date, minutes: number) => new Date(startedAt.getTime() + minutes * 60_000);

/** Time limit of one Level lesson. A Boss keeps its own duration. */
export const ATTEMPT_DURATION_SEC = 1200;

/** Leaving the screen this many times submits a Level or Boss attempt. */
export function violationLimit(raw = process.env.VIOLATION_LIMIT): number {
  const limit = Number(raw);
  return Number.isInteger(limit) && limit >= 1 && limit <= 20 ? limit : 3;
}

/** How often the running server finalizes attempts whose time is over. */
export const EXPIRY_SWEEP_MS = 15_000;
export const MAX_FOCUS_EVENTS = 200;
