import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { LeaderboardService } from '../services/leaderboardService';
import { leaderboardFilters } from '../validators/dashboardValidators';

export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  getLeaderboard = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized.' });
      }

      res.setHeader('Cache-Control', 'private, no-store');
      const filter = leaderboardFilters.parse(req.query);
      const players = await this.leaderboardService.getPeriodLeaderboard(userId, filter.period, filter.metric);
      return res.status(200).json({ ...filter, players });
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: 'Dữ liệu không hợp lệ.', errors: error.flatten().fieldErrors });
      }
      next(error);
    }
  };
}
