import { randomUUID } from 'node:crypto';
import { prisma } from '../config/prisma';
import { ATTEMPT_DURATION_SEC, violationLimit } from '../config/examConfig';
import { AttemptEngine } from '../services/attemptEngine';
import { finalizeExpiredAttempts } from '../services/attemptExpiry';
import { levelAttemptAdapter, LevelAttemptService } from '../services/levelAttemptService';

const engine = new AttemptEngine(levelAttemptAdapter);
const service = new LevelAttemptService();
const tag = randomUUID().slice(0, 8);
let userId: string;
let levelId: string;
let tenseId: string;
const previousFallback = process.env.ENABLE_PRESENT_SIMPLE_TEACHING_FALLBACK;

beforeAll(async () => {
  expect(new URL(process.env.DATABASE_URL ?? '').pathname).toMatch(/^\/todo_app_coin_test_\d+$/);
  process.env.ENABLE_PRESENT_SIMPLE_TEACHING_FALLBACK = 'true';
  userId = (await prisma.user.create({ data: { email: `lock-${tag}@test.local` } })).id;
  tenseId = (await prisma.tense.create({ data: { code: `LOCK_${tag}`, name: 'Lock', order: 900 } })).id;
  levelId = (await prisma.level.create({ data: { tenseId, order: 1, name: 'Lock', passScore: 70, coinReward: 0,
    questions: { create: Array.from({ length: 10 }, (_, i) => ({ type: 'MULTIPLE_CHOICE' as const, prompt: `Q${i}`,
      payload: { options: ['a', 'b', 'c', 'd'] }, correctAnswer: 0, order: i + 1 })) } } })).id;
});

afterAll(async () => {
  process.env.ENABLE_PRESENT_SIMPLE_TEACHING_FALLBACK = previousFallback;
  await prisma.levelAttempt.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } });
  await prisma.tense.delete({ where: { id: tenseId } });
  await prisma.$disconnect();
});

const leave = (attemptId: string, eventId: string = randomUUID(), awayMs?: number) =>
  engine.recordFocus(userId, attemptId, { eventId, type: 'FULLSCREEN_EXIT', awayMs });

it('gives a Level 20 minutes from the server and keeps that deadline on resume', async () => {
  const first = await service.start(userId, levelId);
  expect(first.deadlineAt!.getTime() - first.startedAt.getTime()).toBe(ATTEMPT_DURATION_SEC * 1000);
  const again = await service.start(userId, levelId);
  expect([again.id, again.deadlineAt]).toEqual([first.id, first.deadlineAt]);
});

it('counts each departure once and submits at the limit with a violation flag', async () => {
  const attempt = await service.start(userId, levelId, { restart: true });
  // Options are shuffled per attempt, so read the right one from the snapshot.
  const first = await prisma.levelAttemptQuestion.findUniqueOrThrow({ where: { id: attempt.questions[0].id } });
  await engine.saveDraft(userId, attempt.id, { questionId: first.id, revision: 1, answer: first.correctAnswer, flagged: false });
  const eventId = randomUUID();
  await leave(attempt.id, eventId);
  const repeated = await leave(attempt.id, eventId, 1500);
  expect(repeated.body).toMatchObject({ recorded: true, violations: 1, violationLimit: violationLimit() });
  expect((await service.get(userId, attempt.id)).violations).toBe(1);
  await leave(attempt.id);
  const last = randomUUID();
  const third = await leave(attempt.id, last);
  expect(third.body).toMatchObject({ violations: 3, attempt: { status: 'COMPLETED', endReason: 'VIOLATION', result: { correctCount: 1 } } });
  // The length of the last absence still arrives after the attempt closed; a new event does not.
  await leave(attempt.id, last, 4000);
  expect((await prisma.attemptFocusEvent.findUniqueOrThrow({ where: { id: last } })).awayMs).toBe(4000);
  expect((await leave(attempt.id)).body).toEqual({ recorded: false });
});

it('hands in blank questions only when the learner asks for it', async () => {
  const attempt = await service.start(userId, levelId);
  await expect(engine.submit(userId, attempt.id)).rejects.toMatchObject({ status: 400 });
  expect((await engine.submit(userId, attempt.id, { allowBlank: true })).body).toMatchObject({ status: 'COMPLETED', endReason: 'SUBMITTED' });
});

it('closes an expired Level without the page being open', async () => {
  const attempt = await service.start(userId, levelId);
  await prisma.levelAttempt.update({ where: { id: attempt.id }, data: { deadlineAt: new Date(Date.now() - 1000) } });
  await finalizeExpiredAttempts();
  expect(await prisma.levelAttempt.findUniqueOrThrow({ where: { id: attempt.id } }))
    .toMatchObject({ status: 'COMPLETED', endReason: 'TIMEOUT', score: 0 });
});
