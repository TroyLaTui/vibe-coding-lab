import { LeaderboardMetric, LeaderboardRepository } from '../repositories/leaderboardRepository';
import { publicName } from './displayName';
import { learningDate, moveDate } from './learningActivity';

export type LeaderboardPeriod = 'week' | 'month' | 'all';

export class LeaderboardService {
  constructor(
    private readonly leaderboardRepository: LeaderboardRepository,
    private readonly now = () => new Date(),
  ) {}

  async getPeriodLeaderboard(currentUserId: string, period: LeaderboardPeriod, metric: LeaderboardMetric) {
    const today = learningDate(this.now());
    const from = period === 'all' ? null : period === 'month' ? moveDate(today, 1 - today.getUTCDate())
      : moveDate(today, -((today.getUTCDay() + 6) % 7));
    const rows = await this.leaderboardRepository.findPeriodTotals(from, today, metric);
    return rows
      .map(row => ({ id: row.id, name: publicName(row), value: row.value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'vi') || a.id.localeCompare(b.id))
      .map(({ id, name, value }, index) => ({ rank: index + 1, name, value, isCurrentUser: id === currentUserId }));
  }
}
