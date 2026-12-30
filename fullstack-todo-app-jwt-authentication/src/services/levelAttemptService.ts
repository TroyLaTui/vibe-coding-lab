import { Prisma, Question, QuestionDifficulty } from '@prisma/client';
import { ATTEMPT_DURATION_SEC, violationLimit } from '../config/examConfig';
import { prisma } from '../config/prisma';
import { AttemptAdapter, AttemptEngine, AttemptView, expireLocked, lockUser, StoredAttempt, unwrap, viewAttempt } from './attemptEngine';
import { CoinRewardService, conquestAmount } from './coinRewardService';
import { hasFillBlankPolicy, validFillBlankPolicy } from './fillBlankGrading';
import { ProgressionService } from './progressionService';
import { isPublishedQuestion, LEVEL_TYPES, publishedQuestionWhere } from './questionBankPolicy';
import { LevelAttemptError, snapshotExplanation, snapshotHint, snapshotQuestion, validAnswer } from './questionContent';
import { StreakService } from './streakService';

export { LevelAttemptError, publicPayload, snapshotQuestion } from './questionContent';

export const LEVEL_QUOTAS: Record<number, Record<QuestionDifficulty, number>> = {
  1: { EASY: 7, MEDIUM: 3, HARD: 0 },
  2: { EASY: 5, MEDIUM: 4, HARD: 1 },
  3: { EASY: 3, MEDIUM: 5, HARD: 2 },
  4: { EASY: 2, MEDIUM: 4, HARD: 4 },
  5: { EASY: 1, MEDIUM: 3, HARD: 6 },
};

const shuffle = <T>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

// Older exclusions are relaxed first, while the difficulty quota is never relaxed.
export function sampleLevelQuestions<T extends Pick<Question, 'id' | 'difficulty'>>(
  pool: T[], quota: Record<QuestionDifficulty, number>, recent: string[][],
): T[] {
  const selected: T[] = [];
  for (const tier of ['EASY', 'MEDIUM', 'HARD'] as QuestionDifficulty[]) {
    const count = quota[tier];
    const candidates = pool.filter(q => q.difficulty === tier);
    if (candidates.length < count) throw new LevelAttemptError(409, `Reviewed ${tier} question pool is insufficient.`);
    const newest = new Set(recent[0] ?? []);
    const older = new Set(recent[1] ?? []);
    const unseen = shuffle(candidates.filter(q => !newest.has(q.id) && !older.has(q.id)));
    const olderOnly = shuffle(candidates.filter(q => older.has(q.id) && !newest.has(q.id)));
    const newestOnly = shuffle(candidates.filter(q => newest.has(q.id)));
    selected.push(...[...unseen, ...olderOnly, ...newestOnly].slice(0, count));
  }
  return shuffle(selected);
}

const fallbackEnabled = () => process.env.NODE_ENV !== 'production' && process.env.ENABLE_PRESENT_SIMPLE_TEACHING_FALLBACK === 'true';

export function reviewedBankReady(
  pool: (Pick<Question, 'code' | 'published' | 'reviewedAt' | 'type' | 'prompt' | 'payload' | 'correctAnswer' | 'difficulty'> &
    Partial<Pick<Question, 'status' | 'archivedAt'>>)[], levelOrder: number,
): boolean {
  const quota = LEVEL_QUOTAS[levelOrder];
  if (!quota || pool.length < 40) return false;
  if (pool.some(q => !isPublishedQuestion(q) || q.type !== LEVEL_TYPES[levelOrder] ||
    !q.prompt.trim() || !validAnswer(q.type, q.payload, q.correctAnswer))) return false;
  if (pool.some(q => q.type === 'FILL_BLANK' && hasFillBlankPolicy(q.payload) &&
    !validFillBlankPolicy(q.payload, q.correctAnswer))) return false;
  if (levelOrder === 1 && pool.some(q => {
    const p = q.payload as Record<string, unknown>;
    const options = p.options;
    return !Array.isArray(options) || options.length !== 4 ||
      options.some(option => typeof option !== 'string' || !option.trim()) ||
      new Set(options.map(option => option.trim().toLowerCase())).size !== 4;
  })) return false;
  return Object.entries(quota).every(([tier, count]) => pool.filter(q => q.difficulty === tier).length >= count);
}

type Attempt = Prisma.LevelAttemptGetPayload<{ include: { questions: true; level: { include: { tense: true } }; _count: { select: { focusEvents: true } } } }>;
const includeAttempt = {
  questions: { orderBy: { position: 'asc' as const } }, level: { include: { tense: true } }, _count: { select: { focusEvents: true } },
};

function toStored(attempt: Attempt): StoredAttempt {
  const { level } = attempt;
  return {
    id: attempt.id, userId: attempt.userId, kind: 'level', mode: 'PRACTICE', status: attempt.status,
    title: `Level ${level.order}: ${level.name}`, startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt,
    completedAt: attempt.completedAt, endReason: attempt.endReason, violations: attempt._count.focusEvents,
    extra: {
      violationLimit: violationLimit(),
      teachingFallback: attempt.teachingFallback,
      level: { id: level.id, tenseId: level.tenseId, order: level.order, name: level.name, passScore: level.passScore,
        coinReward: attempt.teachingFallback ? 0 : conquestAmount(level.tense.code, 'LEVEL', level.order) },
    },
    questions: attempt.questions.map(q => ({
      ...q, explanation: snapshotExplanation(q.payload), hint: snapshotHint(q.payload),
    })),
    result: attempt.status === 'COMPLETED' ? {
      score: attempt.score, correctCount: Math.round((attempt.score ?? 0) / 10), total: attempt.questions.length,
      stars: attempt.stars, passed: (attempt.score ?? 0) >= level.passScore, coinAwarded: attempt.coinAwarded,
      coinReason: attempt.coinReason ?? ((attempt.coinAwarded ?? 0) > 0 ? 'LEGACY_REWARD' : attempt.score === 100 ? 'LEGACY_PERFECT' : 'NOT_PERFECT'),
      correctAnswers: Object.fromEntries(attempt.questions.map(q => [q.id, q.correctAnswer])),
    } : null,
  };
}

export const levelAttemptAdapter: AttemptAdapter = {
  async find(tx, userId, id) {
    const attempt = await tx.levelAttempt.findFirst({ where: { id, userId }, include: includeAttempt });
    return attempt && toStored(attempt);
  },
  updateQuestion: (tx, id, data) => tx.levelAttemptQuestion.update({ where: { id }, data }),
  focusOwner: levelAttemptId => ({ levelAttemptId }),
  violationLimit: () => violationLimit(),
  allowEarlySubmit: true,
  async finish(tx, { id: attemptId, userId }, { at, reason, correctCount, answeredCount }) {
    const attempt = await tx.levelAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: includeAttempt });
    const { level, levelId } = attempt;
    const score = correctCount * 10;
    const stars = score >= 90 ? 3 : score >= 70 ? 2 : score >= level.passScore ? 1 : 0;
    const passed = score >= level.passScore;
    const where = { userId_levelId: { userId, levelId } };
    const progress = await tx.levelProgress.findUnique({ where });
    const reward = await new CoinRewardService(tx).claimConquest({
      userId, target: 'LEVEL', targetId: levelId, attemptId, tenseCode: level.tense.code, levelOrder: level.order,
      perfect: correctCount === 10, previouslyPerfect: progress?.bestScore === 100, teachingFallback: attempt.teachingFallback,
    });
    await tx.levelProgress.upsert({ where,
      create: { userId, levelId, bestScore: score, stars, passedAt: passed ? at : null },
      update: { bestScore: Math.max(score, progress?.bestScore ?? 0), stars: Math.max(stars, progress?.stars ?? 0),
        passedAt: progress?.passedAt ?? (passed ? at : null), lastPlayedAt: at } });
    await tx.levelAttempt.update({ where: { id: attemptId }, data: {
      status: 'COMPLETED', score, stars, coinAwarded: reward.amount, coinReason: reward.reason, completedAt: at, endReason: reason,
    } });
    // A lesson left blank until the clock ran out is not a learning day.
    if (!attempt.teachingFallback && answeredCount > 0) {
      await StreakService.recordActivity(tx, userId, { type: 'attempt', score, at, startedAt: attempt.startedAt });
    }
  },
};

export class LevelAttemptService {
  private readonly engine = new AttemptEngine(levelAttemptAdapter);

  async get(userId: string, attemptId: string) {
    return unwrap<AttemptView>(await this.engine.get(userId, attemptId));
  }

  /** Confirms one answer: it is graded and can no longer change. */
  async saveAnswer(userId: string, attemptId: string, questionId: string, answer: unknown) {
    return unwrap<Record<string, unknown>>(await this.engine.confirm(userId, attemptId, { questionId, answer }));
  }

  async submit(userId: string, attemptId: string) {
    return unwrap<AttemptView>(await this.engine.submit(userId, attemptId));
  }

  /** Returns the attempt in progress. With `restart` that attempt is set aside, not deleted. */
  async start(userId: string, levelId: string, { restart = false } = {}) {
    return prisma.$transaction(async tx => {
      await lockUser(tx, userId);
      const level = await tx.level.findUnique({ where: { id: levelId } });
      if (!level || level.order < 1 || level.order > 5) throw new LevelAttemptError(404, 'Không tìm thấy bài học này.');
      if (!await new ProgressionService(tx).levelUnlocked(userId, level)) throw new LevelAttemptError(403, 'Bài học này chưa mở khóa.');
      const active = await tx.levelAttempt.findFirst({ where: { userId, levelId, status: 'ACTIVE' }, include: includeAttempt });
      // Starting again never resets the clock; an expired attempt is closed and shown first.
      const current = active && await expireLocked(tx, levelAttemptAdapter, toStored(active));
      if (current && !restart) return viewAttempt(current);
      if (active && current?.status === 'ACTIVE') await tx.levelAttempt.update({ where: { id: active.id }, data: { status: 'ABANDONED', completedAt: new Date() } });
      const pool = await tx.question.findMany({ where: { levelId, ...publishedQuestionWhere } });
      const quota = LEVEL_QUOTAS[level.order];
      let chosen: Question[];
      let teachingFallback = false;
      if (reviewedBankReady(pool, level.order)) {
        const recentAttempts = await tx.levelAttempt.findMany({
          where: { userId, levelId, status: { in: ['COMPLETED', 'ABANDONED'] } }, orderBy: { completedAt: 'desc' }, take: 2,
          include: { questions: { select: { questionId: true } } },
        });
        chosen = sampleLevelQuestions(pool, quota, recentAttempts.map(a => a.questions.map(q => q.questionId)));
      } else if (fallbackEnabled()) {
        const teaching = await tx.question.findMany({ where: { levelId, status: null, order: { lte: 10 } }, orderBy: { order: 'asc' } });
        if (teaching.length !== 10) throw new LevelAttemptError(409, 'Teaching fallback requires exactly ten questions.');
        chosen = teaching;
        teachingFallback = true;
      } else {
        throw new LevelAttemptError(409, 'Bài học này chưa đủ câu hỏi đã duyệt.');
      }
      const startedAt = new Date();
      const attempt = await tx.levelAttempt.create({ data: { userId, levelId, teachingFallback, startedAt,
        deadlineAt: new Date(startedAt.getTime() + ATTEMPT_DURATION_SEC * 1000), questions: { create: chosen.map((q, i) => ({
        questionId: q.id, position: i + 1, type: q.type, prompt: q.prompt, ...snapshotQuestion(q), difficulty: q.difficulty,
      })) } }, include: includeAttempt });
      return viewAttempt(toStored(attempt));
    });
  }

  /** Closes lessons whose time is over, so lists never show a finished one as open. */
  async closeExpired(userId: string, levelId?: string) {
    const expired = await prisma.levelAttempt.findMany({
      where: { userId, levelId, status: 'ACTIVE', deadlineAt: { lte: new Date() } }, select: { id: true },
    });
    for (const { id } of expired) await this.engine.get(userId, id);
  }

  /** What the introduction screen shows before the clock starts. Creates nothing. */
  async intro(userId: string, levelId: string) {
    const level = await prisma.level.findUnique({ where: { id: levelId } });
    if (!level || level.order < 1 || level.order > 5) throw new LevelAttemptError(404, 'Không tìm thấy bài học này.');
    await this.closeExpired(userId, levelId);
    const [unlocked, active] = await Promise.all([
      new ProgressionService().levelUnlocked(userId, level),
      prisma.levelAttempt.findFirst({ where: { userId, levelId, status: 'ACTIVE' },
        select: { id: true, deadlineAt: true, _count: { select: { focusEvents: true } } } }),
    ]);
    return {
      id: level.id, tenseId: level.tenseId, order: level.order, name: level.name, passScore: level.passScore,
      unlocked, questionCount: 10, durationMinutes: ATTEMPT_DURATION_SEC / 60, violationLimit: violationLimit(),
      activeAttempt: active && { id: active.id, deadlineAt: active.deadlineAt, violations: active._count.focusEvents },
      serverNow: new Date(),
    };
  }

  async completedHistory(userId: string, tenseId: string) {
    return prisma.levelAttempt.findMany({
      where: { userId, status: 'COMPLETED', level: { tenseId, order: { gte: 1, lte: 5 } } },
      orderBy: { completedAt: 'desc' },
      take: 100,
      select: { id: true, levelId: true, completedAt: true, score: true, endReason: true },
    });
  }
}
