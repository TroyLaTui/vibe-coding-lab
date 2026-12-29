import { randomInt } from 'node:crypto';
import { AssignmentStatus, Prisma } from '@prisma/client';
import { deadlineFrom } from '../config/examConfig';
import { prisma } from '../config/prisma';
import { conflict, HttpError, notFound } from '../errors/httpError';
import { AssignmentInput } from '../validators/assignmentValidators';
import { AttemptAdapter, AttemptEngine, expireLocked, lockUser, StoredAttempt, Tx, viewAttempt } from './attemptEngine';
import { publicName } from './displayName';
import { hasAnswer, snapshotExplanation, snapshotHint, snapshotQuestion } from './questionContent';

/** 422 with one message per field, so the form can show it next to the control. */
export class FieldError extends HttpError {
  constructor(readonly fields: Record<string, string>) {
    super(422, 'INCOMPLETE', 'Hãy bổ sung các mục còn thiếu.');
  }
}

const missing = () => notFound('Không tìm thấy bài giao này.', 'ASSIGNMENT_NOT_FOUND');
const changed = () => conflict('Bài giao đã thay đổi. Hãy tải lại trang.', 'ASSIGNMENT_CHANGED');

type AttemptRow = Prisma.AssignmentAttemptGetPayload<{ include: { questions: true; assignment: { include: { classroom: true } } } }>;
const includeAttempt = { questions: { orderBy: { position: 'asc' as const } }, assignment: { include: { classroom: true } } };

function toStored(attempt: AttemptRow): StoredAttempt {
  const { assignment } = attempt;
  return {
    id: attempt.id, userId: attempt.userId, kind: 'assignment', mode: attempt.mode, status: attempt.status, title: assignment.title,
    startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt, completedAt: attempt.completedAt, endReason: attempt.endReason,
    extra: { assignment: { id: assignment.id, title: assignment.title, className: assignment.classroom?.name ?? '' } },
    questions: attempt.questions.map(q => ({ ...q, explanation: snapshotExplanation(q.payload), hint: snapshotHint(q.payload) })),
    result: attempt.status === 'COMPLETED' ? { score: attempt.score, correctCount: attempt.correctCount, total: attempt.questions.length } : null,
  };
}

/** Teacher assignments are graded and kept, but never add XP, Coin or streak days. */
export const assignmentAttemptAdapter: AttemptAdapter = {
  async find(tx, userId, id) {
    const attempt = await tx.assignmentAttempt.findFirst({ where: { id, userId }, include: includeAttempt });
    return attempt && toStored(attempt);
  },
  updateQuestion: (tx, id, data) => tx.assignmentAttemptQuestion.update({ where: { id }, data: data as Prisma.AssignmentAttemptQuestionUncheckedUpdateInput }),
  async finish(tx, attempt, { at, reason, correctCount }) {
    await tx.assignmentAttempt.update({ where: { id: attempt.id }, data: {
      status: 'COMPLETED', correctCount, score: Math.round(correctCount * 100 / attempt.questions.length), completedAt: at, endReason: reason,
    } });
  },
  focusOwner: assignmentAttemptId => ({ assignmentAttemptId }),
};

const engine = new AttemptEngine(assignmentAttemptAdapter);
async function closeExpired(where: Prisma.AssignmentAttemptWhereInput) {
  const expired = await prisma.assignmentAttempt.findMany({
    where: { ...where, status: 'ACTIVE', deadlineAt: { lte: new Date() } }, select: { id: true, userId: true },
  });
  for (const { id, userId } of expired) await engine.get(userId, id);
}

// ---- Teacher ----------------------------------------------------------------

const teacherInclude = {
  classroom: { select: { id: true, name: true, _count: { select: { members: true } } } },
  questions: { orderBy: { position: 'asc' as const },
    include: { question: { select: { id: true, prompt: true, type: true, status: true, topic: true, level: { select: { order: true, name: true } } } } } },
} satisfies Prisma.AssignmentInclude;
type TeacherRow = Prisma.AssignmentGetPayload<{ include: typeof teacherInclude }>;

const teacherView = ({ questions, classroom, ...row }: TeacherRow) => ({
  id: row.id, title: row.title, description: row.description, mode: row.mode, durationMinutes: row.durationMinutes, status: row.status,
  version: row.version, publishedAt: row.publishedAt, closedAt: row.closedAt, updatedAt: row.updatedAt,
  classroom: classroom && { id: classroom.id, name: classroom.name, members: classroom._count.members },
  questions: questions.map(q => ({
    id: q.questionId, position: q.position, prompt: q.prompt ?? q.question.prompt, type: q.type ?? q.question.type,
    status: q.question.status, topic: q.question.topic, level: q.question.level,
  })),
});

async function ownedAssignment(tx: Tx, teacherId: string, id: string) {
  const row = await tx.assignment.findFirst({ where: { id, teacherId }, include: teacherInclude });
  if (!row) throw missing();
  return row;
}

async function checkReferences(tx: Tx, teacherId: string, input: AssignmentInput) {
  if (input.classroomId && !await tx.classroom.findFirst({ where: { id: input.classroomId, teacherId }, select: { id: true } })) {
    throw new FieldError({ classroomId: 'Không tìm thấy lớp này trong danh sách lớp của bạn.' });
  }
  const usable = await tx.question.count({ where: { id: { in: input.questionIds }, createdById: teacherId, status: 'PUBLISHED' } });
  if (usable !== input.questionIds.length) {
    throw new FieldError({ questionIds: 'Chỉ chọn được câu hỏi của bạn đã xuất bản và chưa ngừng dùng.' });
  }
}

const settings = (input: AssignmentInput) => ({
  title: input.title, description: input.description, mode: input.mode, classroomId: input.classroomId,
  durationMinutes: input.mode === 'EXAM' ? input.durationMinutes : null,
});
const ordered = (assignmentId: string, ids: string[]) => ids.map((questionId, i) => ({ assignmentId, questionId, position: i + 1 }));

export async function listTeacherAssignments(teacherId: string) {
  const rows = await prisma.assignment.findMany({
    where: { teacherId }, orderBy: { updatedAt: 'desc' }, take: 200,
    include: { classroom: { select: { id: true, name: true } }, _count: { select: { questions: true } },
      attempts: { where: { status: 'COMPLETED' }, select: { userId: true } } },
  });
  return { items: rows.map(row => ({
    id: row.id, title: row.title, mode: row.mode, status: row.status, durationMinutes: row.durationMinutes, version: row.version,
    classroom: row.classroom, questionCount: row._count.questions, submittedCount: new Set(row.attempts.map(a => a.userId)).size,
    updatedAt: row.updatedAt, publishedAt: row.publishedAt,
  })) };
}

export const getTeacherAssignment = async (teacherId: string, id: string) => teacherView(await ownedAssignment(prisma, teacherId, id));

export function createAssignment(teacherId: string, input: AssignmentInput) {
  return prisma.$transaction(async tx => {
    await checkReferences(tx, teacherId, input);
    const { id } = await tx.assignment.create({ data: { teacherId, ...settings(input) } });
    await tx.assignmentQuestion.createMany({ data: ordered(id, input.questionIds) });
    return teacherView(await ownedAssignment(tx, teacherId, id));
  });
}

async function claim(tx: Tx, teacherId: string, id: string, version: number, from: AssignmentStatus, data: Prisma.AssignmentUncheckedUpdateManyInput) {
  const { count } = await tx.assignment.updateMany({
    where: { id, teacherId, version, status: from }, data: { ...data, version: { increment: 1 } },
  });
  if (count !== 1) {
    await ownedAssignment(tx, teacherId, id);
    throw changed();
  }
}

export function updateAssignment(teacherId: string, id: string, version: number, input: AssignmentInput) {
  return prisma.$transaction(async tx => {
    await claim(tx, teacherId, id, version, 'DRAFT', settings(input));
    await checkReferences(tx, teacherId, input);
    await tx.assignmentQuestion.deleteMany({ where: { assignmentId: id } });
    await tx.assignmentQuestion.createMany({ data: ordered(id, input.questionIds) });
    return teacherView(await ownedAssignment(tx, teacherId, id));
  });
}

/** Freezes the question content: later edits to the bank never reach this assignment. */
export function publishAssignment(teacherId: string, id: string, version: number) {
  return prisma.$transaction(async tx => {
    await claim(tx, teacherId, id, version, 'DRAFT', { status: 'PUBLISHED', publishedAt: new Date() });
    const row = await tx.assignment.findUniqueOrThrow({ where: { id }, include: { questions: { include: { question: true } } } });
    const fields: Record<string, string> = {};
    if (!row.classroomId) fields.classroomId = 'Hãy chọn lớp nhận bài.';
    if (!row.questions.length) fields.questionIds = 'Hãy chọn ít nhất một câu hỏi.';
    else if (row.questions.some(q => q.question.status !== 'PUBLISHED')) fields.questionIds = 'Có câu hỏi đã ngừng dùng. Hãy bỏ câu đó ra.';
    if (row.mode === 'EXAM' && !row.durationMinutes) fields.durationMinutes = 'Bài thi cần thời lượng.';
    if (Object.keys(fields).length) throw new FieldError(fields);
    for (const { id: rowId, question } of row.questions) {
      await tx.assignmentQuestion.update({ where: { id: rowId }, data: {
        type: question.type, prompt: question.prompt,
        payload: question.payload as Prisma.InputJsonValue, correctAnswer: question.correctAnswer as Prisma.InputJsonValue,
      } });
    }
    return teacherView(await ownedAssignment(tx, teacherId, id));
  }, { timeout: 15_000 });
}

/** Closing stops new attempts only; students already inside keep their own deadline. */
export function setAssignmentOpen(teacherId: string, id: string, version: number, open: boolean) {
  return prisma.$transaction(async tx => {
    await claim(tx, teacherId, id, version, open ? 'CLOSED' : 'PUBLISHED',
      open ? { status: 'PUBLISHED', closedAt: null } : { status: 'CLOSED', closedAt: new Date() });
    return teacherView(await ownedAssignment(tx, teacherId, id));
  });
}

export function deleteAssignmentDraft(teacherId: string, id: string) {
  return prisma.$transaction(async tx => {
    const { count } = await tx.assignment.deleteMany({ where: { id, teacherId, status: 'DRAFT' } });
    if (!count) {
      await ownedAssignment(tx, teacherId, id);
      throw conflict('Chỉ xóa được bài còn là bản nháp.', 'ASSIGNMENT_PUBLISHED');
    }
    return { deleted: true };
  });
}

export function duplicateAssignment(teacherId: string, id: string) {
  return prisma.$transaction(async tx => {
    const source = await ownedAssignment(tx, teacherId, id);
    const copy = await tx.assignment.create({ data: {
      teacherId, title: `${source.title} (bản sao)`.slice(0, 120), description: source.description, mode: source.mode,
      durationMinutes: source.durationMinutes, classroomId: source.classroomId,
    } });
    const usable = source.questions.filter(q => q.question.status === 'PUBLISHED').map(q => q.questionId);
    await tx.assignmentQuestion.createMany({ data: ordered(copy.id, usable) });
    return teacherView(await ownedAssignment(tx, teacherId, copy.id));
  });
}

export async function assignmentResults(teacherId: string, id: string) {
  const assignment = await ownedAssignment(prisma, teacherId, id);
  await closeExpired({ assignmentId: id });
  const [members, attempts] = await Promise.all([
    prisma.classroomMember.findMany({ where: { classroomId: assignment.classroomId ?? '' }, include: { user: { select: { id: true, displayName: true } } } }),
    prisma.assignmentAttempt.findMany({ where: { assignmentId: id, status: { not: 'ABANDONED' } }, orderBy: { startedAt: 'desc' },
      include: { user: { select: { id: true, displayName: true } }, focusEvents: { select: { type: true, awayMs: true } } } }),
  ]);
  const people = new Map([...members, ...attempts].map(row => [row.user.id, row.user]));
  return {
    title: assignment.title, mode: assignment.mode, total: assignment.questions.length,
    rows: [...people.values()].map(user => {
      const own = attempts.filter(a => a.userId === user.id);
      const latest = own[0];
      return {
        name: publicName(user), attempts: own.length, status: latest?.status ?? 'NOT_STARTED',
        score: latest?.score ?? null, correctCount: latest?.correctCount ?? null,
        bestScore: own.reduce<number | null>((best, a) => a.score === null ? best : Math.max(best ?? 0, a.score), null),
        completedAt: latest?.completedAt ?? null, endReason: latest?.endReason ?? null,
        leftScreen: latest?.focusEvents.length ?? 0,
        awaySeconds: Math.round((latest?.focusEvents ?? []).reduce((sum, e) => sum + (e.awayMs ?? 0), 0) / 1000),
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'vi')),
  };
}

// ---- Student ----------------------------------------------------------------

// A student sees an assignment through the class, and keeps seeing it after having done it.
const visibleTo = (userId: string): Prisma.AssignmentWhereInput => ({ OR: [
  { status: 'PUBLISHED', classroom: { members: { some: { userId } } } },
  { status: { in: ['PUBLISHED', 'CLOSED'] }, attempts: { some: { userId, status: { not: 'ABANDONED' } } } },
] });
const studentInclude = (userId: string) => ({
  classroom: { select: { name: true, members: { where: { userId }, select: { userId: true } } } },
  _count: { select: { questions: true } },
  attempts: { where: { userId, status: { not: 'ABANDONED' as const } }, orderBy: { startedAt: 'desc' as const },
    include: { questions: { select: { draftAnswer: true, submittedAnswer: true } } } },
});

function studentView(row: Prisma.AssignmentGetPayload<{ include: ReturnType<typeof studentInclude> }>) {
  const active = row.attempts.find(a => a.status === 'ACTIVE');
  const finished = row.attempts.filter(a => a.status === 'COMPLETED');
  const open = row.status === 'PUBLISHED' && Boolean(row.classroom?.members.length);
  return {
    id: row.id, title: row.title, description: row.description, mode: row.mode, durationMinutes: row.durationMinutes,
    className: row.classroom?.name ?? '', questionCount: row._count.questions, closed: !open, serverNow: new Date(),
    canStart: Boolean(active) || (open && (row.mode === 'PRACTICE' || !finished.length)),
    activeAttempt: active ? { id: active.id, deadlineAt: active.deadlineAt, total: active.questions.length,
      done: active.questions.filter(q => hasAnswer(row.mode === 'PRACTICE' ? q.submittedAnswer : q.submittedAnswer ?? q.draftAnswer)).length } : null,
    attempts: finished.slice(0, 20).map(a => ({ id: a.id, score: a.score, correctCount: a.correctCount, completedAt: a.completedAt, endReason: a.endReason })),
  };
}

export async function listStudentAssignments(userId: string) {
  await closeExpired({ userId });
  const rows = await prisma.assignment.findMany({ where: visibleTo(userId), include: studentInclude(userId), orderBy: { publishedAt: 'desc' }, take: 100 });
  return { items: rows.map(studentView) };
}

export async function getStudentAssignment(userId: string, id: string) {
  await closeExpired({ userId, assignmentId: id });
  const row = await prisma.assignment.findFirst({ where: { AND: [{ id }, visibleTo(userId)] }, include: studentInclude(userId) });
  if (!row) throw missing();
  return studentView(row);
}

export function startAssignment(userId: string, id: string, { restart = false } = {}) {
  return prisma.$transaction(async tx => {
    await lockUser(tx, userId);
    const attempts = await tx.assignmentAttempt.findMany({ where: { userId, assignmentId: id, status: { not: 'ABANDONED' } }, include: includeAttempt });
    const active = attempts.find(a => a.status === 'ACTIVE');
    if (active && !(restart && active.mode === 'PRACTICE')) {
      return viewAttempt(await expireLocked(tx, assignmentAttemptAdapter, toStored(active)));
    }
    const assignment = await tx.assignment.findFirst({
      where: { id, status: 'PUBLISHED', classroom: { members: { some: { userId } } } }, include: { questions: { orderBy: { position: 'asc' } } },
    });
    if (!assignment) throw missing();
    // Exams are taken once: another start shows the finished attempt instead of a fresh clock.
    if (assignment.mode === 'EXAM' && attempts.length) return viewAttempt(toStored(attempts[0]));
    if (active) await tx.assignmentAttempt.update({ where: { id: active.id }, data: { status: 'ABANDONED', completedAt: new Date() } });
    const startedAt = new Date();
    const attempt = await tx.assignmentAttempt.create({ data: {
      userId, assignmentId: id, mode: assignment.mode, startedAt,
      deadlineAt: assignment.mode === 'EXAM' ? deadlineFrom(startedAt, assignment.durationMinutes!) : null,
      questions: { create: assignment.questions.map((q, i) => ({
        position: i + 1, type: q.type!, prompt: q.prompt!, ...snapshotQuestion({ type: q.type!, payload: q.payload, correctAnswer: q.correctAnswer }),
      })) },
    }, include: includeAttempt });
    return viewAttempt(toStored(attempt));
  });
}

// ---- Classes ----------------------------------------------------------------

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
const classMissing = () => notFound('Không tìm thấy lớp này.', 'CLASS_NOT_FOUND');

async function withFreshCode<T>(write: (joinCode: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await write(newCode());
    } catch (error) {
      if (attempt >= 4 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    }
  }
}

export async function listClassrooms(teacherId: string) {
  const rows = await prisma.classroom.findMany({ where: { teacherId }, orderBy: { createdAt: 'desc' },
    include: { members: { orderBy: { joinedAt: 'asc' }, include: { user: { select: { id: true, displayName: true } } } } } });
  return { items: rows.map(row => ({ id: row.id, name: row.name, joinCode: row.joinCode,
    members: row.members.map(m => ({ id: m.userId, name: publicName(m.user), joinedAt: m.joinedAt })) })) };
}

export const createClassroom = (teacherId: string, name: string) => withFreshCode(joinCode =>
  prisma.classroom.create({ data: { teacherId, name, joinCode }, select: { id: true, name: true, joinCode: true } }));

async function ownedClass(teacherId: string, id: string) {
  if (!await prisma.classroom.findFirst({ where: { id, teacherId }, select: { id: true } })) throw classMissing();
}

export async function updateClassroom(teacherId: string, id: string, change: { name?: string; newCode?: boolean }) {
  await ownedClass(teacherId, id);
  return withFreshCode(joinCode => prisma.classroom.update({
    where: { id }, data: { name: change.name, ...(change.newCode ? { joinCode } : {}) }, select: { id: true, name: true, joinCode: true },
  }));
}

export async function removeMember(teacherId: string, id: string, userId: string) {
  await ownedClass(teacherId, id);
  await prisma.classroomMember.deleteMany({ where: { classroomId: id, userId } });
  return { removed: true };
}

export async function joinClassroom(userId: string, code: string) {
  const room = await prisma.classroom.findUnique({ where: { joinCode: code }, select: { id: true, name: true } });
  if (!room) throw notFound('Mã lớp chưa đúng. Hãy hỏi lại giáo viên.', 'CLASS_CODE_INVALID');
  await prisma.classroomMember.createMany({ data: [{ classroomId: room.id, userId }], skipDuplicates: true });
  return room;
}

export async function listMyClasses(userId: string) {
  const rows = await prisma.classroomMember.findMany({ where: { userId }, orderBy: { joinedAt: 'asc' }, include: { classroom: { select: { id: true, name: true } } } });
  return { items: rows.map(row => row.classroom) };
}

export async function leaveClassroom(userId: string, classroomId: string) {
  await prisma.classroomMember.deleteMany({ where: { classroomId, userId } });
  return { left: true };
}
