import { BossQuestion, Prisma } from '@prisma/client';
import { deadlineFrom, defaultBossMinutes, violationLimit } from '../config/examConfig';
import { prisma } from '../config/prisma';
import { AttemptAdapter, AttemptEngine, AttemptView, expireLocked, lockUser, StoredAttempt, unwrap, viewAttempt } from './attemptEngine';
import { CoinRewardService } from './coinRewardService';
import { LevelAttemptService } from './levelAttemptService';
import { ProgressionService } from './progressionService';
import { hasAnswer, snapshotHint, validAnswer } from './questionContent';
import { StreakService } from './streakService';

export class BossError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

const TOTAL = 10;
type AttemptWithQuestions = Prisma.BossAttemptGetPayload<{ include: { questions: true; boss: { include: { tense: true } }; _count: { select: { focusEvents: true } } } }>;
const includeAttempt = {
  questions: { orderBy: { position: 'asc' as const } }, boss: { include: { tense: true } }, _count: { select: { focusEvents: true } },
};
const starsFor = (score: number, passThreshold = 7) => score < passThreshold ? 0 : score >= 9 ? 3 : score === 8 ? 2 : score === 7 ? 1 : 0;
function validQuestion(question: BossQuestion): boolean {
  const payload = question.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !question.prompt.trim() || !question.explanation.trim()) return false;
  const p = payload as Record<string, unknown>;
  const strings = (value: unknown, minimum: number) => Array.isArray(value) && value.length >= minimum && value.every(item => typeof item === 'string' && item.trim().length > 0);
  let shape = false;
  switch (question.type) {
    case 'MULTIPLE_CHOICE': shape = strings(p.options, 2); break;
    case 'FILL_BLANK': shape = typeof p.sentence === 'string' && p.sentence.includes('___'); break;
    case 'MATCHING': shape = strings(p.left, 1) && strings(p.right, 2); break;
    case 'CLOZE': shape = Array.isArray(p.segments) && p.segments.length >= 2 && p.segments.every(item => typeof item === 'string') && strings(p.bank, 2); break;
    case 'TRUE_FALSE_NOT_GIVEN': shape = typeof p.passage === 'string' && p.passage.trim().length > 0 && typeof p.statement === 'string' && p.statement.trim().length > 0; break;
  }
  return shape && validAnswer(question.type, payload, question.correctAnswer);
}

function toStored(attempt: AttemptWithQuestions): StoredAttempt {
  const { boss, correctCount } = attempt;
  const passed = correctCount >= boss.passThreshold;
  return {
    id: attempt.id, userId: attempt.userId, kind: 'boss', mode: 'EXAM', status: attempt.status, title: boss.name,
    startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt, completedAt: attempt.completedAt, endReason: attempt.endReason, violations: attempt._count.focusEvents,
    extra: { violationLimit: violationLimit(), bossId: boss.id, boss: { id: boss.id, tenseId: boss.tenseId, name: boss.name, sourceStart: boss.sourceStart,
      sourceEnd: boss.sourceEnd, passThreshold: boss.passThreshold } },
    questions: attempt.questions.map(q => ({ ...q, questionId: undefined, explanation: q.explanation, hint: snapshotHint(q.payload) })),
    result: attempt.status === 'COMPLETED' ? {
      score: correctCount * 10, correctCount, total: attempt.questions.length, passed, stars: starsFor(correctCount, boss.passThreshold),
      bossHp: passed ? 0 : 100 - correctCount * 10, coinAwarded: attempt.coinAwarded,
      coinReason: attempt.coinReason ?? (correctCount === TOTAL ? 'LEGACY_PERFECT' : 'NOT_PERFECT'),
    } : null,
  };
}

export const bossAttemptAdapter: AttemptAdapter = {
  async find(tx, userId, id) {
    const attempt = await tx.bossAttempt.findFirst({ where: { id, userId }, include: includeAttempt });
    return attempt && toStored(attempt);
  },
  updateQuestion: (tx, id, data, at) => tx.bossAttemptQuestion.update({
    where: { id }, data: { ...data, ...('submittedAnswer' in data ? { answeredAt: at } : {}) },
  }),
  async finish(tx, { id: attemptId, userId, startedAt }, { at, reason, correctCount, answeredCount }) {
    const { boss, bossId } = await tx.bossAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { boss: { include: { tense: true } } } });
    const stars = starsFor(correctCount, boss.passThreshold);
    const passed = correctCount >= boss.passThreshold;
    const where = { userId_bossId: { userId, bossId } };
    const prior = await tx.bossProgress.findUnique({ where });
    const reward = await new CoinRewardService(tx).claimConquest({
      userId, target: 'BOSS', targetId: bossId, attemptId, tenseCode: boss.tense.code,
      perfect: correctCount === TOTAL, previouslyPerfect: prior?.bestScore === TOTAL,
    });
    await tx.bossProgress.upsert({ where,
      create: { userId, bossId, bestScore: correctCount, bestStars: stars, passedAt: passed ? at : null },
      update: { bestScore: Math.max(prior?.bestScore ?? 0, correctCount), bestStars: Math.max(prior?.bestStars ?? 0, stars),
        passedAt: prior?.passedAt ?? (passed ? at : null) },
    });
    await tx.bossAttempt.update({ where: { id: attemptId }, data: {
      status: 'COMPLETED', correctCount, currentPosition: TOTAL + 1, version: { increment: 1 }, completedAt: at, endReason: reason,
      coinAwarded: reward.amount, coinReason: reward.reason,
    } });
    // Opening an exam and leaving it blank is not a learning day.
    if (answeredCount > 0) {
      await StreakService.recordActivity(tx, userId, { type: 'attempt', score: correctCount * 10, at, startedAt });
    }
  },
  focusOwner: bossAttemptId => ({ bossAttemptId }),
  violationLimit: () => violationLimit(),
};

export class BossService {
  private readonly engine = new AttemptEngine(bossAttemptAdapter);

  async journey(userId: string, tenseId: string) {
    const tense = await prisma.tense.findUnique({ where: { id: tenseId } });
    if (!tense) throw new BossError(404, 'Không tìm thấy thì này.');
    await this.closeExpired(userId);
    await new LevelAttemptService().closeExpired(userId);
    const [levels, bosses, levelProgress, bossProgress, openLevels, openBosses] = await Promise.all([
      prisma.level.findMany({ where: { tenseId, ...(tense.code === 'PRESENT_SIMPLE' ? { order: { lte: 5 } } : {}) }, orderBy: { order: 'asc' } }),
      prisma.bossCheckpoint.findMany({ where: { tenseId, published: true }, orderBy: { groupIndex: 'asc' } }),
      prisma.levelProgress.findMany({ where: { userId, level: { tenseId } } }),
      prisma.bossProgress.findMany({ where: { userId, boss: { tenseId } } }),
      prisma.levelAttempt.findMany({ where: { userId, status: 'ACTIVE', level: { tenseId } },
        select: { id: true, levelId: true, deadlineAt: true, questions: { select: { submittedAnswer: true } } } }),
      prisma.bossAttempt.findMany({ where: { userId, status: 'ACTIVE', boss: { tenseId } },
        select: { id: true, bossId: true, deadlineAt: true, questions: { select: { submittedAnswer: true, draftAnswer: true } } } }),
    ]);
    const openByLevel = new Map(openLevels.map(a => [a.levelId, {
      id: a.id, done: a.questions.filter(q => q.submittedAnswer !== null).length, total: a.questions.length, deadlineAt: a.deadlineAt,
    }]));
    const openByBoss = new Map(openBosses.map(a => [a.bossId, {
      id: a.id, done: a.questions.filter(q => hasAnswer(q.submittedAnswer ?? q.draftAnswer)).length, total: a.questions.length, deadlineAt: a.deadlineAt,
    }]));
    const lp = new Map(levelProgress.map(p => [p.levelId, p]));
    const bp = new Map(bossProgress.map(p => [p.bossId, p]));
    const bossByEnd = new Map(bosses.map(b => [b.sourceEnd, b]));
    const levelByOrder = new Map(levels.map(l => [l.order, l]));
    const nodes: Record<string, unknown>[] = [];
    for (const level of levels) {
      const previous = levelByOrder.get(level.order - 1);
      const previousPassed = level.order === 1 || Boolean(previous && lp.get(previous.id)?.passedAt);
      const gate = (level.order - 1) % 5 === 0 && level.order > 1 ? bossByEnd.get(level.order - 1) : null;
      const unlocked = ProgressionService.levelAccessible(level.order, previousPassed, Boolean(gate && bp.get(gate.id)?.passedAt));
      nodes.push({ type: 'LEVEL', id: level.id, order: level.order, name: level.name, unlocked, passed: Boolean(lp.get(level.id)?.passedAt), starsEarned: lp.get(level.id)?.stars ?? 0, activeAttempt: openByLevel.get(level.id) ?? null });
      const boss = bossByEnd.get(level.order);
      if (boss) {
        const source = Array.from({ length: 5 }, (_, i) => levelByOrder.get(boss.sourceStart + i));
        const bossUnlocked = ProgressionService.bossAccessible(source.map(l => Boolean(l && lp.get(l.id)?.passedAt)));
        const p = bp.get(boss.id);
        nodes.push({ type: 'BOSS', id: boss.id, name: boss.name, groupIndex: boss.groupIndex, sourceStart: boss.sourceStart, sourceEnd: boss.sourceEnd, unlocked: bossUnlocked, passed: Boolean(p?.passedAt), bestScore: p?.bestScore ?? 0, bestStars: p?.bestStars ?? 0, activeAttempt: openByBoss.get(boss.id) ?? null });
      }
    }
    return { tense: { id: tense.id, name: tense.name }, nodes, serverNow: new Date() };
  }

  async getBoss(userId: string, bossId: string) {
    const boss = await prisma.bossCheckpoint.findUnique({ where: { id: bossId } });
    if (!boss?.published) throw new BossError(404, 'Không tìm thấy Boss.');
    await this.closeExpired(userId, bossId);
    const [unlocked, progress, active] = await Promise.all([
      new ProgressionService().bossUnlocked(userId, boss),
      prisma.bossProgress.findUnique({ where: { userId_bossId: { userId, bossId } } }),
      prisma.bossAttempt.findFirst({ where: { userId, bossId, status: 'ACTIVE' }, select: { id: true, startedAt: true, deadlineAt: true, _count: { select: { focusEvents: true } } } }),
    ]);
    return { id: boss.id, tenseId: boss.tenseId, name: boss.name, groupIndex: boss.groupIndex, sourceStart: boss.sourceStart, sourceEnd: boss.sourceEnd, passThreshold: boss.passThreshold, unlocked, passed: Boolean(progress?.passedAt), bestScore: progress?.bestScore ?? 0, bestStars: progress?.bestStars ?? 0,
      questionCount: TOTAL, durationMinutes: boss.durationMinutes ?? defaultBossMinutes(), violationLimit: violationLimit(),
      activeAttempt: active && { id: active.id, startedAt: active.startedAt, deadlineAt: active.deadlineAt, violations: active._count.focusEvents },
      serverNow: new Date() };
  }

  async start(userId: string, bossId: string) {
    return prisma.$transaction(async tx => {
      await lockUser(tx, userId);
      const boss = await tx.bossCheckpoint.findUnique({ where: { id: bossId } });
      if (!boss?.published) throw new BossError(404, 'Không tìm thấy Boss.');
      if (!await new ProgressionService(tx).bossUnlocked(userId, boss)) throw new BossError(403, 'Boss chưa mở khóa.');
      const active = await tx.bossAttempt.findFirst({ where: { userId, bossId, status: 'ACTIVE' }, include: includeAttempt });
      // Starting again never resets the clock; a finished one is shown before a new one can begin.
      if (active) return viewAttempt(await expireLocked(tx, bossAttemptAdapter, toStored(active)));
      const levels = await tx.level.findMany({ where: { tenseId: boss.tenseId, order: { gte: boss.sourceStart, lte: boss.sourceEnd } }, orderBy: { order: 'asc' } });
      if (levels.length !== 5) throw new BossError(409, 'Bài thử thách chưa sẵn sàng.');
      const pool = (await tx.bossQuestion.findMany({ where: { bossId, published: true, sourceLevelId: { in: levels.map(l => l.id) } } })).filter(validQuestion);
      const selected: BossQuestion[] = [];
      for (const level of levels) {
        const candidates = pool.filter(q => q.sourceLevelId === level.id);
        if (candidates.length < 2) throw new BossError(409, 'Bài thử thách chưa đủ câu hỏi.');
        // Random order is server-owned; never use a client-provided selection.
        selected.push(...this.shuffle(candidates).slice(0, 2));
      }
      const shuffled = this.shuffle(selected);
      const startedAt = new Date();
      const attempt = await tx.bossAttempt.create({
        data: { userId, bossId, startedAt, deadlineAt: deadlineFrom(startedAt, boss.durationMinutes ?? defaultBossMinutes()), questions: { create: shuffled.map((q, i) => ({
          bossQuestionId: q.id, sourceLevelId: q.sourceLevelId, position: i + 1, type: q.type,
          prompt: q.prompt, payload: q.payload as Prisma.InputJsonValue, correctAnswer: q.correctAnswer as Prisma.InputJsonValue, explanation: q.explanation,
        })) } },
        include: includeAttempt,
      });
      return viewAttempt(toStored(attempt));
    });
  }

  private shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  private async closeExpired(userId: string, bossId?: string) {
    const expired = await prisma.bossAttempt.findMany({
      where: { userId, bossId, status: 'ACTIVE', deadlineAt: { lte: new Date() } }, select: { id: true },
    });
    for (const { id } of expired) await this.engine.get(userId, id);
  }

  async getAttempt(userId: string, attemptId: string) {
    return unwrap<AttemptView>(await this.engine.get(userId, attemptId));
  }
}
