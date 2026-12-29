import { randomUUID } from 'node:crypto';
import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../app';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { finalizeExpiredAttempts } from '../services/attemptExpiry';
import { publishedQuestionWhere } from '../services/questionBankPolicy';

jest.setTimeout(60000);

const tag = randomUUID();
const TYPES = [
  { order: 1, question: { type: 'MULTIPLE_CHOICE', prompt: 'Chọn động từ đúng.', payload: { options: ['go', 'goes', 'going'], explanation: 'EXPLAIN-1', studentHint: 'HINT-1' }, correctAnswer: 1 } },
  { order: 2, question: { type: 'FILL_BLANK', prompt: 'Điền từ.', payload: { sentence: 'She ___ to school.', acceptedAnswers: ['goes', 'walks'], explanation: 'EXPLAIN-2' }, correctAnswer: 'goes' } },
  { order: 3, question: { type: 'MATCHING', prompt: 'Nối câu.', payload: { left: ['I', 'She', 'They two'], right: ['run', 'runs', 'both run'], explanation: 'EXPLAIN-3' }, correctAnswer: [0, 1, 2] } },
  { order: 4, question: { type: 'CLOZE', prompt: 'Điền đoạn.', payload: { segments: ['He ', ' tea and ', ' milk.'], bank: ['drinks', 'likes', 'drink'], explanation: 'EXPLAIN-4' }, correctAnswer: [0, 1] } },
  { order: 5, question: { type: 'TRUE_FALSE_NOT_GIVEN', prompt: 'Đọc rồi chọn.', payload: { passage: 'Mai walks.', statement: 'Mai runs.', explanation: 'EXPLAIN-5' }, correctAnswer: 'FALSE' } },
];
type User = { id: string; email: string; role: Role };
let teacher: User, rival: User, student: User, outsider: User;
let tenseId: string;
const levels: string[] = [];

const as = (user: User) => ({
  get: (url: string) => request(app).get(url).set('Cookie', cookie(user)),
  post: (url: string, body: object = {}) => request(app).post(url).set('Cookie', cookie(user)).send(body),
  put: (url: string, body: object) => request(app).put(url).set('Cookie', cookie(user)).send(body),
  delete: (url: string) => request(app).delete(url).set('Cookie', cookie(user)),
});
const cookie = (user: User) => 'token=' + jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_SECRET);

beforeAll(async () => {
  const url = new URL(process.env.DATABASE_URL ?? '');
  expect(url.hostname).toBe('localhost');
  expect(url.pathname).toMatch(/^\/todo_app_coin_test_\d+$/);
  const tense = await prisma.tense.create({ data: { code: `ASSIGN_${tag}`, name: 'Thì thử nghiệm', order: 900 } });
  tenseId = tense.id;
  for (const { order } of TYPES) {
    levels.push((await prisma.level.create({ data: { tenseId, order, name: `Dạng ${order}`, passScore: 70, coinReward: 0 } })).id);
  }
  [teacher, rival, student, outsider] = await Promise.all((['TEACHER', 'TEACHER', 'STUDENT', 'STUDENT'] as Role[])
    .map((role, i) => prisma.user.create({ data: { email: `assign-${i}-${tag}@test.local`, role } })));
});

afterAll(async () => {
  const ids = [teacher, rival, student, outsider].map(user => user.id);
  await prisma.assignmentAttempt.deleteMany({ where: { userId: { in: ids } } });
  await prisma.assignment.deleteMany({ where: { teacherId: { in: ids } } });
  await prisma.question.deleteMany({ where: { createdById: { in: ids }, supersedesId: { not: null } } });
  await prisma.question.deleteMany({ where: { createdById: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.tense.delete({ where: { id: tenseId } });
  await prisma.$disconnect();
});

async function publishedQuestions() {
  const ids: string[] = [];
  for (const [i, { question }] of TYPES.entries()) {
    const created = await as(teacher).post('/api/teacher/questions', { levelId: levels[i], question: { ...question, difficulty: 'EASY', topic: 'Thói quen' } }).expect(201);
    const live = await as(teacher).post(`/api/teacher/questions/${created.body.id}/publish`, { version: created.body.version }).expect(200);
    expect(live.body).toMatchObject({ status: 'PUBLISHED', published: false, reviewedAt: null });
    ids.push(created.body.id);
  }
  return ids;
}

async function classWith(member: User) {
  const room = (await as(teacher).post('/api/teacher/classrooms', { name: 'Lớp 6A' }).expect(201)).body;
  await as(member).post('/api/classes/join', { code: room.joinCode.toLowerCase() }).expect(200);
  return room as { id: string; joinCode: string };
}

const input = (questionIds: string[], classroomId: string | null, extra = {}) =>
  ({ title: 'Kiểm tra 15 phút', description: 'Làm cẩn thận nhé.', mode: 'EXAM', durationMinutes: 15, classroomId, questionIds, ...extra });

it('keeps an unfinished draft, then names each missing field when publishing', async () => {
  const draft = await as(teacher).post('/api/teacher/questions', { levelId: levels[0],
    question: { type: 'MULTIPLE_CHOICE', difficulty: 'EASY', prompt: 'Câu dở', payload: { options: ['a', ' A '] } } }).expect(201);
  const failed = await as(teacher).post(`/api/teacher/questions/${draft.body.id}/publish`, { version: 0 }).expect(422);
  expect(failed.body.issues.map((issue: { path: string }) => issue.path).sort()).toEqual(['correctAnswer', 'payload.explanation', 'payload.options.1']);
  await as(teacher).post(`/api/teacher/questions/${draft.body.id}/submit`, { version: 0 }).expect(422);
  await as(rival).get(`/api/teacher/questions/${draft.body.id}`).expect(404);
  await as(rival).post(`/api/teacher/questions/${draft.body.id}/publish`, { version: 0 }).expect(404);
  await as(student).get('/api/teacher/questions').expect(403);
  await as(teacher).post(`/api/teacher/questions/${draft.body.id}/archive`, { version: 0 }).expect(200);
});

it('runs teacher → class → student exam without leaking answers, and freezes the content', async () => {
  const questionIds = await publishedQuestions();
  expect(await prisma.question.count({ where: { id: { in: questionIds }, ...publishedQuestionWhere } })).toBe(0);
  const search = await as(teacher).get('/api/teacher/questions').query({ q: 'ĐỘNG từ', status: 'PUBLISHED', topic: 'thói quen', tenseId }).expect(200);
  expect(search.body.items.map((item: { id: string }) => item.id)).toEqual([questionIds[0]]);

  const incomplete = await as(teacher).post('/api/teacher/assignments', input([], null, { durationMinutes: null })).expect(201);
  const refused = await as(teacher).post(`/api/teacher/assignments/${incomplete.body.id}/publish`, { version: 0 }).expect(422);
  expect(Object.keys(refused.body.fields).sort()).toEqual(['classroomId', 'durationMinutes', 'questionIds']);
  await as(teacher).post('/api/teacher/assignments', input([], null, { durationMinutes: 0 })).expect(400);
  await as(teacher).delete(`/api/teacher/assignments/${incomplete.body.id}`).expect(200);

  const room = await classWith(student);
  await as(rival).post('/api/teacher/assignments', input(questionIds, null)).expect(422);
  await as(rival).post('/api/teacher/assignments', input([], room.id)).expect(422);
  const draft = (await as(teacher).post('/api/teacher/assignments', input(questionIds, room.id)).expect(201)).body;
  expect((await as(student).get('/api/assignments').expect(200)).body.items).toEqual([]);
  await as(student).post(`/api/assignments/${draft.id}/attempts`).expect(404);
  await as(rival).get(`/api/teacher/assignments/${draft.id}`).expect(404);
  await as(rival).post(`/api/teacher/assignments/${draft.id}/publish`, { version: draft.version }).expect(404);
  await as(student).get('/api/teacher/assignments').expect(403);
  const live = (await as(teacher).post(`/api/teacher/assignments/${draft.id}/publish`, { version: draft.version }).expect(200)).body;
  await as(teacher).put(`/api/teacher/assignments/${draft.id}`, { version: live.version, assignment: input([], room.id) }).expect(409);

  await as(outsider).get(`/api/assignments/${draft.id}`).expect(404);
  await as(outsider).post(`/api/assignments/${draft.id}/attempts`).expect(404);
  const seen = await as(student).get(`/api/assignments/${draft.id}`).expect(200);
  expect(seen.body).toMatchObject({ title: 'Kiểm tra 15 phút', questionCount: 5, durationMinutes: 15, canStart: true, activeAttempt: null });
  const starts = await Promise.all([1, 2].map(() => as(student).post(`/api/assignments/${draft.id}/attempts`)));
  expect(starts.map(res => res.status)).toEqual([200, 200]);
  expect(starts[0].body.id).toBe(starts[1].body.id);
  const attempt = starts[0].body;
  const leak = /correctAnswer|EXPLAIN|HINT|acceptedAnswers|isCorrect/;
  for (const body of [seen.body, attempt]) expect(JSON.stringify(body)).not.toMatch(leak);

  // Publishing a revision and retiring the original must not reach the running attempt.
  const original = await prisma.question.findUniqueOrThrow({ where: { id: questionIds[0] } });
  const revision = (await as(teacher).post('/api/teacher/questions', { levelId: levels[0], supersedesId: original.id,
    question: { ...TYPES[0].question, difficulty: 'EASY', prompt: 'Bản mới.' } }).expect(201)).body;
  await as(teacher).post(`/api/teacher/questions/${revision.id}/publish`, { version: 0 }).expect(200);
  expect((await prisma.question.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('ARCHIVED');

  const url = `/api/attempts/assignment/${attempt.id}`;
  const rows = await prisma.assignmentAttemptQuestion.findMany({ where: { attemptId: attempt.id }, orderBy: { position: 'asc' } });
  for (const [i, row] of rows.entries()) {
    const answer = i === 1 ? '  WALKS ' : i === 2 ? [null, null, 0] : row.correctAnswer;
    await as(student).put(url + '/draft', { questionId: row.id, revision: 1, flagged: i === 0, answer }).expect(200);
  }
  await as(outsider).put(url + '/draft', { questionId: rows[0].id, revision: 2, flagged: false, answer: 0 }).expect(404);
  await as(outsider).get(url).expect(404);
  expect(JSON.stringify((await as(student).get(url).expect(200)).body)).not.toMatch(leak);
  const [done, again] = await Promise.all([as(student).post(url + '/submit'), as(student).post(url + '/submit')]);
  expect(done.body.result).toEqual({ score: 80, correctCount: 4, total: 5 });
  expect(again.body.result).toEqual(done.body.result);
  expect(done.body.questions[0]).toMatchObject({ prompt: 'Chọn động từ đúng.', hint: 'HINT-1', review: { explanation: 'EXPLAIN-1', isCorrect: true } });
  expect(done.body.questions[2]).toMatchObject({ answer: [null, null, 0], review: { isCorrect: false } });

  // One exam per student: a new start returns the finished attempt and rewards nothing.
  expect((await as(student).post(`/api/assignments/${draft.id}/attempts`, { restart: true }).expect(200)).body).toMatchObject({ id: attempt.id, status: 'COMPLETED' });
  expect(await prisma.coinTransaction.count({ where: { userId: student.id } })).toBe(0);
  expect(await prisma.dailyActivity.count({ where: { userId: student.id } })).toBe(0);
  const results = await as(teacher).get(`/api/teacher/assignments/${draft.id}/results`).expect(200);
  expect(results.body.rows).toEqual([expect.objectContaining({ status: 'COMPLETED', score: 80, endReason: 'SUBMITTED', leftScreen: 0 })]);
  expect(JSON.stringify(results.body)).not.toContain('@');
  await as(rival).get(`/api/teacher/assignments/${draft.id}/results`).expect(404);

  await as(teacher).post(`/api/teacher/assignments/${draft.id}/close`, { version: live.version }).expect(200);
  await as(teacher).delete(`/api/teacher/classrooms/${room.id}/members/${student.id}`).expect(200);
  expect((await as(student).get(`/api/assignments/${draft.id}`).expect(200)).body).toMatchObject({ closed: true, canStart: false, attempts: [{ score: 80 }] });
});

it('ends a timed assignment on the server and lets practice be repeated and restarted', async () => {
  const questionIds = await publishedQuestions();
  const room = await classWith(student);
  const make = async (extra: object) => {
    const draft = (await as(teacher).post('/api/teacher/assignments', input(questionIds, room.id, extra)).expect(201)).body;
    await as(teacher).post(`/api/teacher/assignments/${draft.id}/publish`, { version: 0 }).expect(200);
    return draft.id as string;
  };
  const examId = await make({ durationMinutes: 1 });
  const exam = (await as(student).post(`/api/assignments/${examId}/attempts`).expect(200)).body;
  expect(Date.parse(exam.deadlineAt) - Date.parse(exam.startedAt)).toBe(60_000);
  await prisma.assignmentAttempt.update({ where: { id: exam.id }, data: { deadlineAt: new Date(Date.now() - 1) } });
  await Promise.all([finalizeExpiredAttempts(), finalizeExpiredAttempts(), as(student).get('/api/assignments')]);
  expect(await prisma.assignmentAttempt.findUnique({ where: { id: exam.id } })).toMatchObject({ status: 'COMPLETED', endReason: 'TIMEOUT', score: 0 });

  const practiceId = await make({ mode: 'PRACTICE' });
  const first = (await as(student).post(`/api/assignments/${practiceId}/attempts`).expect(200)).body;
  expect(first).toMatchObject({ mode: 'PRACTICE', deadlineAt: null });
  expect(first.questions[0].hint).toBe('HINT-1');
  const url = `/api/attempts/assignment/${first.id}`;
  const row = await prisma.assignmentAttemptQuestion.findFirstOrThrow({ where: { attemptId: first.id, position: 1 } });
  const confirmed = await as(student).post(url + '/confirm', { questionId: row.id, answer: row.correctAnswer }).expect(200);
  expect(confirmed.body.question.review).toMatchObject({ isCorrect: true, explanation: 'EXPLAIN-1' });
  await as(student).post(url + '/confirm', { questionId: row.id, answer: ((row.correctAnswer as number) + 1) % 3 }).expect(409);
  await as(student).post(url + '/submit').expect(400);
  const second = (await as(student).post(`/api/assignments/${practiceId}/attempts`, { restart: true }).expect(200)).body;
  expect(second.id).not.toBe(first.id);
  expect((await as(student).put(url + '/draft', { questionId: row.id, revision: 9, flagged: false, answer: 0 }).expect(409)).body.code).toBe('ATTEMPT_ENDED');
});

it('serves the wallet while the shop is not configured, and hides login details in public names', async () => {
  const wallet = await as(student).get('/api/wallet').expect(200);
  expect(wallet.body).toEqual({ balance: 0, currency: 'Coin' });
  await prisma.user.update({ where: { id: student.id }, data: { coinBalance: 35 } });
  if (!await prisma.shopSettings.count()) {
    const shop = await as(student).get('/api/shop/items').expect(503);
    expect(shop.body.code).toBe('SHOP_NOT_CONFIGURED');
  }
  expect((await as(student).get('/api/wallet').expect(200)).body.balance).toBe(35);
  await request(app).get('/api/wallet').expect(401);
  expect((await as(student).get('/api/profile').expect(200)).body.publicName).toMatch(/^Học sinh \d{4}$/);
  await as(student).put('/api/profile', { displayName: 'me@mail.com' }).expect(400);
  expect((await as(student).put('/api/profile', { displayName: ' Minh Anh ' }).expect(200)).body).toMatchObject({ displayName: 'Minh Anh', publicName: 'Minh Anh' });
});
