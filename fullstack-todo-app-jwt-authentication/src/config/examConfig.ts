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

/** How often the running server finalizes attempts whose time is over. */
export const EXPIRY_SWEEP_MS = 15_000;
export const MAX_FOCUS_EVENTS = 200;
