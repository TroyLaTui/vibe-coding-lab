import { NextFunction, Request, Response } from 'express';
import { BossError, BossService } from '../services/bossService';

const service = new BossService();
const param = (value: string | string[]) => Array.isArray(value) ? value[0] : value;

const handle = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.id) return res.status(401).json({ message: 'Unauthorized.' });
    return res.json(await fn(req));
  } catch (error) {
    if (error instanceof BossError) return res.status(error.status).json({ message: error.message });
    next(error);
  }
};

export const getJourney = handle(req => service.journey(req.user!.id, param(req.params.tenseId)));
export const getBoss = handle(req => service.getBoss(req.user!.id, param(req.params.bossId)));
export const startBossAttempt = handle(req => service.start(req.user!.id, param(req.params.bossId)));
export const getBossAttempt = handle(req => service.getAttempt(req.user!.id, param(req.params.attemptId)));
// The one-question-at-a-time endpoint revealed answers during the exam, so it is gone for good.
export const retiredBossAnswer = (_req: Request, res: Response) =>
  res.status(410).json({ code: 'CLIENT_OUTDATED', message: 'Trang đã có bản mới. Hãy tải lại trang để làm bài tiếp.' });
