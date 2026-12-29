import { z } from 'zod';

export const emptyDashboardInput = z.object({}).strict();
export const freezePurchaseInput = z.object({ requestId: z.string().uuid() }).strict();
export const milestoneClaimParams = z.object({ id: z.string().regex(/^(streak|level)-\d{1,3}$/) }).strict();
// XP this week is the default everywhere. Coin is not a metric: spending it must not cost a rank.
export const leaderboardFilters = z.object({
  period: z.enum(['week', 'month', 'all']).default('week'), metric: z.enum(['xp', 'time']).default('xp'),
}).strict();
