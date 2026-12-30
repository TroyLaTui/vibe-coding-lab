import { EXPIRY_SWEEP_MS } from '../config/examConfig';
import { prisma } from '../config/prisma';
import { assignmentAttemptAdapter } from './assignmentService';
import { AttemptEngine } from './attemptEngine';
import { bossAttemptAdapter } from './bossService';
import { levelAttemptAdapter } from './levelAttemptService';

const levels = new AttemptEngine(levelAttemptAdapter);
const bosses = new AttemptEngine(bossAttemptAdapter);
const assignments = new AttemptEngine(assignmentAttemptAdapter);

/**
 * Closes and grades every attempt whose time is over, whether or not its page is open.
 * Reading an expired attempt finalizes it under the user lock, so running this from several
 * processes at once is safe: each attempt is still graded and rewarded once.
 */
export async function finalizeExpiredAttempts(limit = 200): Promise<{ finalized: number; failed: number }> {
  const where = { status: 'ACTIVE' as const, deadlineAt: { lte: new Date() } };
  const options = { where, select: { id: true, userId: true }, orderBy: { deadlineAt: 'asc' as const }, take: limit };
  const [levelRows, bossRows, assignmentRows] = await Promise.all([prisma.levelAttempt.findMany(options), prisma.bossAttempt.findMany(options), prisma.assignmentAttempt.findMany(options)]);
  let finalized = 0;
  let failed = 0;
  for (const [engine, rows] of [[levels, levelRows], [bosses, bossRows], [assignments, assignmentRows]] as const) {
    for (const { id, userId } of rows) {
      try {
        await engine.get(userId, id);
        finalized += 1;
      } catch (error) {
        failed += 1;
        console.error(`Could not finalize attempt ${id}:`, error instanceof Error ? error.message : error);
      }
    }
  }
  return { finalized, failed };
}

/** For a long-running server. Serverless hosts use `npm run attempts:finalize` from a scheduler. */
export function startExpirySweeper(intervalMs = EXPIRY_SWEEP_MS) {
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      const { finalized } = await finalizeExpiredAttempts();
      if (finalized) console.log(`Finalized ${finalized} expired attempt(s).`);
    } catch (error) {
      console.error('Expiry sweep failed:', error instanceof Error ? error.message.trim().split('\n').pop() : error);
    } finally {
      running = false;
    }
  };
  void sweep();
  const timer = setInterval(() => void sweep(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
