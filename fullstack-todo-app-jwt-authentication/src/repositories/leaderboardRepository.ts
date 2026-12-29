import { prisma } from '../config/prisma';
import { Role } from '@prisma/client';

export type LeaderboardMetric = 'xp' | 'time';

// Test accounts are left out by their flag only, never by guessing from a name or email.
const ranked = { role: Role.STUDENT, isTest: false };

export class LeaderboardRepository {
  async findPeriodTotals(from: Date | null, through: Date, metric: LeaderboardMetric) {
    return prisma.$transaction(async tx => {
      const totals = await tx.dailyActivity.groupBy({
        by: ['userId'],
        where: { date: { gte: from ?? undefined, lte: through }, user: ranked },
        _sum: { xp: true, seconds: true },
      });
      const field = metric === 'xp' ? 'xp' : 'seconds';
      const scores = new Map(totals.map(row => [row.userId, row._sum[field]]));
      const students = await tx.user.findMany({
        where: { id: { in: [...scores.keys()] }, ...ranked },
        select: { id: true, displayName: true },
      });
      return students.flatMap(student => {
        const value = scores.get(student.id);
        return value ? [{ ...student, value }] : [];
      });
    }, { isolationLevel: 'RepeatableRead' });
  }
}
