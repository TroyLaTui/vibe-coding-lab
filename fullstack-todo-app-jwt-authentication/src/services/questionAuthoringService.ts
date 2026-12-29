import { Prisma, QuestionStatus, QuestionType, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { prisma } from '../config/prisma';
import { levelBankProblem, questionContentSchema, QuestionDraft } from '../validators/questionAuthoringValidators';
import { reviewedBankReady } from './levelAttemptService';
import { LEVEL_TYPES, publishedQuestionWhere } from './questionBankPolicy';

type Actor = { id: string; role: Role };
type ListFilters = {
  levelId?: string; tenseId?: string; topic?: string; type?: QuestionType; q?: string; status?: QuestionStatus; before?: string; limit: number;
};
type CreateInput = { levelId: string; supersedesId?: string; question: QuestionDraft };
type DraftInput = { version: number; question: QuestionDraft };

export class QuestionAuthoringError extends Error {
  constructor(readonly status: number, message: string, readonly issues?: { path: string; message: string }[]) { super(message); }
}

function ownership(actor: Actor): Prisma.QuestionWhereInput {
  return { status: { not: null }, createdById: actor.role === Role.ADMIN ? { not: null } : actor.id };
}

async function findQuestion(db: Prisma.TransactionClient, actor: Actor, id: string) {
  const question = await db.question.findFirst({ where: { id, ...ownership(actor) }, include: { level: true } });
  if (!question) throw new QuestionAuthoringError(404, 'Không tìm thấy câu hỏi này.');
  return question;
}

function assertLevelQuestion(levelOrder: number, question: { type: QuestionType }) {
  if (LEVEL_TYPES[levelOrder] !== question.type) throw new QuestionAuthoringError(422, 'Dạng câu hỏi phải khớp với Level đã chọn.');
}

type StoredQuestion = { type: string; prompt: string; difficulty: string; topic: string | null; payload: unknown; correctAnswer: unknown; level: { order: number; passScore: number } };
function validateStoredQuestion(question: StoredQuestion, forLevelBank = true) {
  const { type, prompt, difficulty, topic, payload, correctAnswer, level } = question;
  const result = questionContentSchema.safeParse({ type, prompt, difficulty, topic, payload, correctAnswer });
  if (!result.success) throw new QuestionAuthoringError(422, 'Câu hỏi chưa hoàn chỉnh. Hãy xem các mục được đánh dấu.',
    result.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  assertLevelQuestion(level.order, result.data);
  if (!forLevelBank) return result.data;
  const problem = levelBankProblem(result.data);
  if (problem) throw new QuestionAuthoringError(422, problem);
  if (level.passScore < 1 || level.passScore > 100) throw new QuestionAuthoringError(422, 'Invalid Level pass score.');
  return result.data;
}

const stored = ({ correctAnswer, ...question }: QuestionDraft) => ({
  ...question, correctAnswer: correctAnswer === null ? Prisma.JsonNull : correctAnswer as Prisma.InputJsonValue,
});

async function updateDraft(actor: Actor, id: string, version: number, data: Prisma.QuestionUncheckedUpdateManyInput) {
  return prisma.$transaction(async tx => {
    const updated = await tx.question.updateMany({
      where: { id, createdById: actor.id, status: 'DRAFT', version, published: false, attemptQuestions: { none: {} } },
      data: { ...data, version: { increment: 1 } },
    });
    const question = await findQuestion(tx, actor, id);
    if (updated.count !== 1) throw new QuestionAuthoringError(409, 'Câu hỏi đã thay đổi hoặc không còn là bản nháp. Hãy tải lại trang.');
    return question;
  });
}

async function withLevelLock<T>(actor: Actor, id: string, action: (tx: Prisma.TransactionClient, question: Awaited<ReturnType<typeof findQuestion>>) => Promise<T>) {
  return prisma.$transaction(async tx => {
    const { levelId } = await findQuestion(tx, actor, id);
    // The lock serializes decisions for different questions in the same bank.
    await tx.$queryRaw`SELECT id FROM levels WHERE id = ${levelId} FOR UPDATE`;
    return action(tx, await findQuestion(tx, actor, id));
  });
}

async function requireReadyBank(tx: Prisma.TransactionClient, level: { id: string; order: number }) {
  const pool = await tx.question.findMany({ where: { levelId: level.id, ...publishedQuestionWhere } });
  if (!reviewedBankReady(pool, level.order)) {
    throw new QuestionAuthoringError(409, 'Change would leave the reviewed question bank below its requirements.');
  }
}

function requireReviewVersion(question: { status: QuestionStatus | null; version: number }, version: number) {
  if (question.status !== 'IN_REVIEW' || question.version !== version) {
    throw new QuestionAuthoringError(409, 'Question is no longer in review at this version.');
  }
}

export async function listQuestions(actor: Actor, filters: ListFilters) {
  const rows = await prisma.question.findMany({
    where: { ...ownership(actor), levelId: filters.levelId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.tenseId ? { level: { tenseId: filters.tenseId } } : {}),
      type: filters.type,
      topic: filters.topic ? { equals: filters.topic, mode: 'insensitive' } : undefined,
      prompt: filters.q ? { contains: filters.q, mode: 'insensitive' } : undefined,
      id: { lt: filters.before },
    },
    orderBy: { id: 'desc' }, take: filters.limit + 1,
    select: { id: true, levelId: true, type: true, prompt: true, difficulty: true, status: true,
      createdById: true, updatedAt: true, version: true, topic: true, published: true, supersedesId: true,
      level: { select: { order: true, name: true, tense: { select: { id: true, name: true } } } } },
  });
  const items = rows.slice(0, filters.limit);
  return { items, next: rows.length > filters.limit ? items[items.length - 1].id : null };
}

export const getQuestion = (actor: Actor, id: string) => findQuestion(prisma, actor, id);

export async function createQuestion(actor: Actor, { levelId, supersedesId, question }: CreateInput) {
  const level = await prisma.level.findFirst({
    where: { id: levelId, isBoss: false, order: { gte: 1, lte: 5 } },
  });
  if (!level) throw new QuestionAuthoringError(404, 'Không tìm thấy Level để soạn câu hỏi.');
  assertLevelQuestion(level.order, question);
  if (supersedesId) {
    const previous = await findQuestion(prisma, actor, supersedesId);
    if (previous.levelId !== levelId || previous.status !== 'PUBLISHED') {
      throw new QuestionAuthoringError(409, 'Chỉ tạo bản sửa cho câu đang xuất bản trong cùng Level.');
    }
  }
  return prisma.question.create({
    data: { ...stored(question), code: `TA-${randomUUID()}`, levelId, order: 11,
      createdById: actor.id, supersedesId, status: 'DRAFT' },
  });
}

export async function editQuestion(actor: Actor, id: string, { version, question }: DraftInput) {
  const current = await findQuestion(prisma, actor, id);
  assertLevelQuestion(current.level.order, question);
  return updateDraft(actor, id, version, stored(question));
}

export async function submitQuestion(actor: Actor, id: string, version: number) {
  const current = await findQuestion(prisma, actor, id);
  validateStoredQuestion(current);
  return updateDraft(actor, id, version, {
    status: 'IN_REVIEW', reviewedById: null, reviewedAt: null, reviewNote: null,
  });
}

/**
 * Publishes to the teacher's own bank, ready for assignments. `published` stays false: only an
 * admin decision (publishQuestion) may put a question into the shared, reward-bearing Levels.
 */
export async function publishOwnQuestion(actor: Actor, id: string, version: number) {
  return prisma.$transaction(async tx => {
    const question = await findQuestion(tx, actor, id);
    validateStoredQuestion(question, false);
    if (question.supersedesId) {
      const previous = await findQuestion(tx, actor, question.supersedesId);
      if (previous.published) throw new QuestionAuthoringError(409, 'Câu gốc đang ở bài học chung. Hãy gửi bản sửa cho quản trị viên duyệt.');
      const archived = await tx.question.updateMany({
        where: { id: previous.id, createdById: actor.id, status: 'PUBLISHED', published: false },
        data: { status: 'ARCHIVED', archivedAt: new Date(), version: { increment: 1 } },
      });
      if (archived.count !== 1) throw new QuestionAuthoringError(409, 'Câu gốc đã được thay bằng bản khác.');
    }
    const { count } = await tx.question.updateMany({
      where: { id, createdById: actor.id, status: 'DRAFT', version }, data: { status: 'PUBLISHED', reviewNote: null, version: { increment: 1 } },
    });
    if (count !== 1) throw new QuestionAuthoringError(409, 'Câu hỏi đã thay đổi hoặc không còn là bản nháp. Hãy tải lại trang.');
    return findQuestion(tx, actor, id);
  });
}

/** Stops new use. Published assignments and past attempts keep their own copy. */
export async function retireOwnQuestion(actor: Actor, id: string, version: number) {
  const question = await findQuestion(prisma, actor, id);
  if (question.published) throw new QuestionAuthoringError(409, 'Câu này đang ở bài học chung. Hãy nhờ quản trị viên ngừng dùng.');
  const { count } = await prisma.question.updateMany({
    where: { id, createdById: actor.id, status: { in: ['DRAFT', 'PUBLISHED'] }, published: false, version },
    data: { status: 'ARCHIVED', archivedAt: new Date(), version: { increment: 1 } },
  });
  if (count !== 1) throw new QuestionAuthoringError(409, 'Câu hỏi đã thay đổi. Hãy tải lại trang.');
  return findQuestion(prisma, actor, id);
}

export async function listTopics(actor: Actor) {
  const rows = await prisma.question.findMany({
    where: { ...ownership(actor), topic: { not: null } }, distinct: ['topic'], select: { topic: true }, orderBy: { topic: 'asc' }, take: 200,
  });
  return { items: rows.map(row => row.topic) };
}

export function publishQuestion(actor: Actor, id: string, version: number) {
  return withLevelLock(actor, id, async (tx, question) => {
    if (question.status === 'PUBLISHED' && question.version === version + 1) return question;
    requireReviewVersion(question, version);
    validateStoredQuestion(question);
    const now = new Date();
    if (question.supersedesId) {
      const archived = await tx.question.updateMany({
        where: { id: question.supersedesId, levelId: question.levelId, createdById: question.createdById, status: 'PUBLISHED' },
        data: { status: 'ARCHIVED', published: false, archivedAt: now, version: { increment: 1 } },
      });
      if (archived.count !== 1) throw new QuestionAuthoringError(409, 'The original question is no longer published.');
    }
    const published = await tx.question.update({ where: { id }, data: {
      status: 'PUBLISHED', published: true, reviewedById: actor.id, reviewedAt: now, version: { increment: 1 },
    }, include: { level: true } });
    if (question.supersedesId) await requireReadyBank(tx, question.level);
    return published;
  });
}

export function rejectQuestion(actor: Actor, id: string, version: number, reason: string) {
  return withLevelLock(actor, id, (tx, question) => {
    requireReviewVersion(question, version);
    return tx.question.update({ where: { id }, data: {
      status: 'DRAFT', reviewNote: reason, reviewedById: actor.id, reviewedAt: new Date(), version: { increment: 1 },
    } });
  });
}

export function archiveQuestion(actor: Actor, id: string, version: number) {
  return withLevelLock(actor, id, async (tx, question) => {
    if (question.status !== 'PUBLISHED' || question.version !== version) {
      throw new QuestionAuthoringError(409, 'Question is no longer published at this version.');
    }
    const archived = await tx.question.update({ where: { id }, data: {
      status: 'ARCHIVED', archivedAt: new Date(), published: false, version: { increment: 1 },
    } });
    if (question.published) await requireReadyBank(tx, question.level);
    return archived;
  });
}
