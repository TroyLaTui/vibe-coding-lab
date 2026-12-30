import { Prisma, QuestionType } from '@prisma/client';
import { MAX_FOCUS_EVENTS } from '../config/examConfig';
import { prisma } from '../config/prisma';
import { HttpError } from '../errors/httpError';
import { fillBlankAcceptedAnswers, hasFillBlankPolicy } from './fillBlankGrading';
import { canonicalAnswer, gradeAnswer, hasAnswer, publicPayload, validAnswer, validDraft } from './questionContent';

/**
 * One lifecycle for Levels, Bosses and teacher assignments. Adapters only know how to load
 * and store their own tables; every rule about time, drafts and grading is here.
 *
 * PRACTICE: each question is confirmed and graded on its own, then becomes read-only.
 * EXAM: answers stay editable drafts, nothing about correctness leaves the server before the end.
 */
export type Tx = Prisma.TransactionClient;
export type AttemptMode = 'PRACTICE' | 'EXAM';
export type EndReason = 'SUBMITTED' | 'TIMEOUT' | 'VIOLATION';

export interface StoredQuestion {
  id: string;
  questionId?: string;
  position: number;
  type: QuestionType;
  prompt: string;
  payload: Prisma.JsonValue;
  correctAnswer: Prisma.JsonValue;
  explanation: string | null;
  hint: string | null;
  draftAnswer: Prisma.JsonValue | null;
  submittedAnswer: Prisma.JsonValue | null;
  isCorrect: boolean | null;
  flagged: boolean;
  revision: number;
}

export interface StoredAttempt {
  id: string;
  userId: string;
  kind: string;
  mode: AttemptMode;
  status: 'ACTIVE' | 'COMPLETED' | 'ABANDONED';
  title: string;
  startedAt: Date;
  deadlineAt: Date | null;
  completedAt: Date | null;
  endReason: string | null;
  /** Times the screen was left; only filled where a limit applies. */
  violations?: number;
  questions: StoredQuestion[];
  /** Kind-specific public fields, merged into the response as they are. */
  extra: Record<string, unknown>;
  result: Record<string, unknown> | null;
}

export interface QuestionChange {
  draftAnswer?: unknown;
  submittedAnswer?: unknown;
  isCorrect?: boolean;
  flagged?: boolean;
  revision?: number;
}

export interface Outcome { at: Date; reason: EndReason; correctCount: number; answeredCount: number }

export interface AttemptAdapter {
  find(tx: Tx, userId: string, attemptId: string): Promise<StoredAttempt | null>;
  updateQuestion(tx: Tx, questionId: string, change: Prisma.LevelAttemptQuestionUncheckedUpdateInput, at: Date): Promise<unknown>;
  finish(tx: Tx, attempt: StoredAttempt, outcome: Outcome): Promise<void>;
  /** Present only where leaving the exam screen is recorded. */
  focusOwner?(attemptId: string): { levelAttemptId: string } | { bossAttemptId: string } | { assignmentAttemptId: string };
  /** Present only where leaving the screen too often submits the attempt. */
  violationLimit?(): number;
  /** A practice attempt that may be handed in with questions still open. */
  allowEarlySubmit?: boolean;
}

/** A reply that must not roll the transaction back (an expired attempt stays finalized). */
export interface Reply { status: number; body: unknown }
const ok = (body: unknown): Reply => ({ status: 200, body });

/** For callers inside the server that prefer an exception to a 409 reply. */
export function unwrap<T>({ status, body }: Reply): T {
  if (status >= 400) {
    const { code, message } = body as { code: string; message: string };
    throw new HttpError(status, code, message);
  }
  return body as T;
}

export const lockUser = (tx: Tx, userId: string) => tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
const json = (value: unknown) => value === null || value === undefined ? Prisma.DbNull : value as Prisma.InputJsonValue;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isExpired = (attempt: StoredAttempt, now: Date) =>
  attempt.status === 'ACTIVE' && attempt.deadlineAt !== null && attempt.deadlineAt <= now;

function viewQuestion(attempt: StoredAttempt, q: StoredQuestion) {
  const confirmed = q.submittedAnswer !== null;
  const finished = attempt.status === 'COMPLETED';
  const reviewable = finished || (attempt.mode === 'PRACTICE' && confirmed && attempt.status === 'ACTIVE');
  return {
    id: q.id, ...(q.questionId ? { questionId: q.questionId } : {}), position: q.position, type: q.type, prompt: q.prompt,
    payload: publicPayload(q.type, q.payload),
    answer: finished ? q.submittedAnswer : q.submittedAnswer ?? q.draftAnswer,
    confirmed, flagged: q.flagged, revision: q.revision,
    // A hint helps while practising; in an exam it would be help from outside.
    ...(q.hint && (attempt.mode === 'PRACTICE' || reviewable) ? { hint: q.hint } : {}),
    ...(reviewable ? { review: {
      correctAnswer: q.correctAnswer, isCorrect: q.isCorrect ?? gradeAnswer(q, q.submittedAnswer), explanation: q.explanation,
      ...(q.type === 'FILL_BLANK' && hasFillBlankPolicy(q.payload) ? { acceptedAnswers: fillBlankAcceptedAnswers(q.payload) } : {}),
    } } : {}),
  };
}

export type AttemptView = ReturnType<typeof publicAttempt> & Record<string, unknown>;
export const viewAttempt = (attempt: StoredAttempt, now = new Date()): AttemptView => publicAttempt(attempt, now);

function publicAttempt(attempt: StoredAttempt, now: Date) {
  return {
    id: attempt.id, kind: attempt.kind, mode: attempt.mode, status: attempt.status, title: attempt.title,
    serverNow: now, startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt,
    completedAt: attempt.completedAt, endReason: attempt.endReason,
    ...attempt.extra,
    ...(attempt.violations === undefined ? {} : { violations: attempt.violations }),
    questions: attempt.questions.map(q => viewQuestion(attempt, q)),
    result: attempt.status === 'COMPLETED' ? attempt.result : null,
  };
}

/** Requires the user row lock. Grades whatever arrived in time and closes the attempt once. */
export async function finalizeLocked(tx: Tx, adapter: AttemptAdapter, attempt: StoredAttempt, reason: EndReason, at: Date) {
  let correctCount = 0;
  let answeredCount = 0;
  for (const q of attempt.questions) {
    const answer = q.submittedAnswer ?? (hasAnswer(q.draftAnswer) ? canonicalAnswer(q, q.draftAnswer) : null);
    const isCorrect = q.submittedAnswer !== null && q.isCorrect !== null ? q.isCorrect : gradeAnswer(q, answer);
    answeredCount += Number(answer !== null);
    correctCount += Number(isCorrect);
    await adapter.updateQuestion(tx, q.id, {
      isCorrect, ...(q.submittedAnswer === null ? { submittedAnswer: json(answer) } : {}),
    }, at);
  }
  await adapter.finish(tx, attempt, { at, reason, correctCount, answeredCount });
  const finished = await adapter.find(tx, attempt.userId, attempt.id);
  if (!finished) throw new Error('Finalized attempt disappeared.');
  return finished;
}

/** Closes the attempt at its deadline if the time is over; otherwise returns it unchanged. */
export const expireLocked = (tx: Tx, adapter: AttemptAdapter, attempt: StoredAttempt, now = new Date()) =>
  isExpired(attempt, now) ? finalizeLocked(tx, adapter, attempt, 'TIMEOUT', attempt.deadlineAt!) : Promise.resolve(attempt);

export class AttemptEngine {
  constructor(private readonly adapter: AttemptAdapter) {}

  private locked(userId: string, attemptId: string, action: (tx: Tx, attempt: StoredAttempt, now: Date) => Promise<Reply>) {
    return prisma.$transaction(async tx => {
      await lockUser(tx, userId);
      const now = new Date();
      const attempt = await this.adapter.find(tx, userId, attemptId);
      if (!attempt) throw new HttpError(404, 'ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài này.');
      return action(tx, await expireLocked(tx, this.adapter, attempt, now), now);
    });
  }

  private ended(attempt: StoredAttempt): Reply {
    const message = attempt.status === 'ABANDONED' ? 'Lượt này đã được thay bằng lượt làm lại.'
      : attempt.endReason === 'TIMEOUT' ? 'Đã hết giờ. Bài đã được nộp tự động.'
      : attempt.endReason === 'VIOLATION' ? 'Em đã rời màn hình quá số lần cho phép. Bài đã được nộp tự động.' : 'Bài này đã được nộp.';
    return { status: 409, body: { code: 'ATTEMPT_ENDED', message, attempt: viewAttempt(attempt) } };
  }

  private question(attempt: StoredAttempt, questionId: string) {
    const question = attempt.questions.find(q => q.id === questionId);
    if (!question) throw new HttpError(400, 'QUESTION_NOT_IN_ATTEMPT', 'Câu hỏi không thuộc lượt làm bài này.');
    return question;
  }

  async get(userId: string, attemptId: string) {
    const attempt = await this.adapter.find(prisma, userId, attemptId);
    if (attempt && !isExpired(attempt, new Date())) return ok(viewAttempt(attempt));
    return this.locked(userId, attemptId, async (_tx, current) => ok(viewAttempt(current)));
  }

  /** Stores the working answer. The revision keeps late or duplicated requests from winning. */
  saveDraft(userId: string, attemptId: string, input: { questionId: string; revision: number; answer: unknown; flagged: boolean }) {
    return this.locked(userId, attemptId, async (tx, attempt, now) => {
      if (attempt.status !== 'ACTIVE') return this.ended(attempt);
      const question = this.question(attempt, input.questionId);
      const locked = question.submittedAnswer !== null;
      const unchanged = question.flagged === input.flagged && (locked || same(question.draftAnswer, input.answer));
      const saved = (revision: number) => ok({ questionId: question.id, revision, serverNow: now });
      if (input.revision === question.revision && unchanged) return saved(question.revision);
      const conflict = (code: string, message: string): Reply =>
        ({ status: 409, body: { code, message, question: viewQuestion(attempt, question), serverNow: now } });
      if (input.revision <= question.revision) return conflict('DRAFT_STALE', 'Câu này vừa được sửa ở nơi khác.');
      if (locked && !same(question.submittedAnswer, input.answer)) return conflict('ANSWER_LOCKED', 'Câu này đã chốt đáp án.');
      if (!locked && !validDraft(question.type, question.payload, input.answer)) {
        throw new HttpError(400, 'INVALID_ANSWER', 'Câu trả lời không hợp lệ.');
      }
      await this.adapter.updateQuestion(tx, question.id, {
        flagged: input.flagged, revision: input.revision, ...(locked ? {} : { draftAnswer: json(input.answer) }),
      }, now);
      return saved(input.revision);
    });
  }

  /** Practice only: grades one question and locks it. Repeating the same answer is harmless. */
  confirm(userId: string, attemptId: string, input: { questionId: string; answer: unknown }) {
    return this.locked(userId, attemptId, async (tx, attempt, now) => {
      if (attempt.status !== 'ACTIVE') return this.ended(attempt);
      if (attempt.mode !== 'PRACTICE') throw new HttpError(409, 'EXAM_MODE', 'Bài thi chỉ được chấm sau khi nộp.');
      const question = this.question(attempt, input.questionId);
      if (!validAnswer(question.type, question.payload, input.answer)) {
        throw new HttpError(400, 'INVALID_ANSWER', 'Câu trả lời không hợp lệ.');
      }
      const answer = canonicalAnswer(question, input.answer);
      const reply = (q: StoredQuestion) => ({ questionId: q.id, saved: true, question: viewQuestion(attempt, q), serverNow: now });
      if (question.submittedAnswer !== null) {
        if (same(question.submittedAnswer, answer)) return ok(reply(question));
        return { status: 409, body: { code: 'ANSWER_LOCKED', message: 'Câu này đã chốt đáp án.', ...reply(question) } };
      }
      const isCorrect = gradeAnswer(question, answer);
      await this.adapter.updateQuestion(tx, question.id, { submittedAnswer: json(answer), isCorrect }, now);
      return ok(reply({ ...question, submittedAnswer: answer as Prisma.JsonValue, isCorrect }));
    });
  }

  /** Safe to repeat or race: the user lock lets only the first call grade and reward. */
  submit(userId: string, attemptId: string, { allowBlank = false } = {}) {
    return this.locked(userId, attemptId, async (tx, attempt, now) => {
      if (attempt.status === 'ABANDONED') return this.ended(attempt);
      if (attempt.status === 'COMPLETED') return ok(viewAttempt(attempt));
      if (attempt.mode === 'PRACTICE' && !(this.adapter.allowEarlySubmit && allowBlank) && attempt.questions.some(q => q.submittedAnswer === null)) {
        throw new HttpError(400, 'ANSWERS_MISSING', 'Hãy chốt đáp án cho tất cả các câu trước khi hoàn thành.');
      }
      return ok(viewAttempt(await finalizeLocked(tx, this.adapter, attempt, 'SUBMITTED', now)));
    });
  }

  /**
   * Records that the screen was left. Where a limit applies, reaching it submits the attempt.
   * The browser cannot reliably block Esc or tab switching, so this server-side count and the
   * automatic submission are the real protection; the overlay in the page is only a reminder.
   */
  recordFocus(userId: string, attemptId: string, event: { eventId: string; type: string; awayMs?: number }) {
    return this.locked(userId, attemptId, async (tx, attempt, now) => {
      const owner = this.adapter.focusOwner?.(attemptId);
      const limit = this.adapter.violationLimit?.();
      if (!owner || (attempt.mode !== 'EXAM' && !limit)) return ok({ recorded: false });
      const report = async (recorded: boolean) => {
        const violations = await tx.attemptFocusEvent.count({ where: owner });
        const state = limit ? { violations, violationLimit: limit } : {};
        if (!limit || violations < limit || attempt.status !== 'ACTIVE') return ok({ recorded, ...state });
        const finished = await finalizeLocked(tx, this.adapter, attempt, 'VIOLATION', now);
        return ok({ recorded, ...state, attempt: viewAttempt(finished) });
      };
      const existing = await tx.attemptFocusEvent.findUnique({ where: { id: event.eventId } });
      if (existing) {
        const mine = Object.entries(owner).every(([key, value]) => existing[key as keyof typeof existing] === value);
        if (!mine) return ok({ recorded: false });
        // The length of an absence is known on return, even after it submitted the attempt.
        if (event.awayMs !== undefined) await tx.attemptFocusEvent.update({ where: { id: existing.id }, data: { awayMs: event.awayMs } });
        return report(true);
      }
      if (attempt.status !== 'ACTIVE') return ok({ recorded: false });
      if (await tx.attemptFocusEvent.count({ where: owner }) >= MAX_FOCUS_EVENTS) return ok({ recorded: false });
      await tx.attemptFocusEvent.create({ data: {
        id: event.eventId, type: event.type, occurredAt: new Date(now.getTime() - (event.awayMs ?? 0)), awayMs: event.awayMs, ...owner,
      } });
      return report(true);
    });
  }
}
