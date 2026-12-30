import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';

const migration = '20261230000000_exam_room_assignments';
// Builds on the exam room, so it is applied together with it.
const later = '20261231000000_level_timer_violations';

it('adds the exam room to a populated database without touching old attempts, scores or balances', async () => {
  const url = new URL(process.env.DATABASE_URL ?? '');
  expect(url.hostname).toBe('localhost');
  expect(url.pathname).toMatch(/^\/todo_app_coin_test_\d+$/);
  const schema = `exam_${randomUUID().replace(/-/g, '')}`;
  url.searchParams.set('schema', schema);
  const temp = mkdtempSync(join(tmpdir(), 'exam-prisma-'));
  const source = resolve(__dirname, '../../prisma');
  const db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const migrate = () => execFileSync(process.execPath, [require.resolve('prisma'), 'migrate', 'deploy', '--schema', join(temp, 'schema.prisma')],
    { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: 'pipe', timeout: 25000 });
  try {
    cpSync(join(source, 'schema.prisma'), join(temp, 'schema.prisma'));
    cpSync(join(source, 'migrations'), join(temp, 'migrations'), { recursive: true, filter: file => !file.endsWith(migration) && !file.endsWith(later) });
    migrate();
    // Same shape as the audited account: 100 Coin, open attempts, one of them answered wrongly.
    for (const sql of [
      `INSERT INTO users (id,email,coin_balance,updated_at) VALUES ('u1','old@test.local',100,now())`,
      `INSERT INTO tenses (id,code,name,"order",updated_at) VALUES ('t1','OLD','Old',1,now())`,
      `INSERT INTO levels (id,tense_id,"order",pass_score,coin_reward,updated_at) VALUES ('l1','t1',1,70,50,now())`,
      `INSERT INTO questions (id,level_id,type,prompt,payload,correct_answer,"order",updated_at) VALUES ('q1','l1','MULTIPLE_CHOICE','Old','{"options":["a","b"]}','1',1,now())`,
      `INSERT INTO level_attempts (id,user_id,level_id,started_at) VALUES ('open','u1','l1','2026-11-01')`,
      `INSERT INTO level_attempts (id,user_id,level_id,status,score,stars,completed_at) VALUES ('done','u1','l1','COMPLETED',100,3,'2026-11-02')`,
      `INSERT INTO level_attempt_questions (id,attempt_id,question_id,position,type,prompt,payload,correct_answer,difficulty,submitted_answer)
         VALUES ('oq','open','q1',1,'MULTIPLE_CHOICE','Old','{"options":["a","b"]}','1','EASY','0'), ('dq','done','q1',1,'MULTIPLE_CHOICE','Old','{"options":["a","b"]}','1','EASY','1')`,
      `INSERT INTO boss_checkpoints (id,tense_id,group_index,source_start,source_end,name,updated_at) VALUES ('b1','t1',1,1,5,'Boss',now())`,
      `INSERT INTO boss_attempts (id,user_id,boss_id,current_position,correct_count,started_at,updated_at) VALUES ('ba','u1','b1',4,3,'2026-11-03',now())`,
    ]) await db.$executeRawUnsafe(sql);
    const tables = ['users', 'questions', 'level_attempts', 'level_attempt_questions', 'boss_checkpoints', 'boss_attempts'];
    // A distinct statement per step: PostgreSQL refuses a cached plan once the columns have changed.
    const dump = async (step: string): Promise<Record<string, Record<string, unknown>[]>> => Object.fromEntries(await Promise.all(tables.map(async table =>
      [table, await db.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${table}" ORDER BY id /* ${step} */`)])));
    const before = await dump('before');
    for (const name of [migration, later]) cpSync(join(source, 'migrations', name), join(temp, 'migrations', name), { recursive: true });
    migrate();
    const after = await dump('after');
    for (const table of tables) {
      expect(after[table]).toHaveLength(before[table].length);
      before[table].forEach((row, i) => expect(after[table][i]).toMatchObject(row));
    }
    expect(await db.bossAttempt.findUnique({ where: { id: 'ba' } })).toMatchObject({ status: 'ACTIVE', deadlineAt: null, endReason: null });
    expect(await db.levelAttemptQuestion.findUnique({ where: { id: 'oq' } })).toMatchObject({ submittedAnswer: 0, draftAnswer: null, flagged: false, revision: 0 });
    await expect(db.bossCheckpoint.update({ where: { id: 'b1' }, data: { durationMinutes: 0 } })).rejects.toThrow(/duration_check/);
  } finally {
    await db.$disconnect();
    rmSync(temp, { recursive: true, force: true });
    await prisma.$executeRaw`DROP SCHEMA IF EXISTS ${Prisma.raw('"' + schema + '"')} CASCADE`;
    await prisma.$disconnect();
  }
}, 55000);
