import { Router } from 'express';
import * as controller from '../controllers/attemptController';
import { requireAuth } from '../middleware/requireAuth';

export const attemptRoutes = Router();
attemptRoutes.use(requireAuth);
attemptRoutes.get('/:kind/:attemptId', controller.getAttempt);
attemptRoutes.put('/:kind/:attemptId/draft', controller.saveDraft);
attemptRoutes.post('/:kind/:attemptId/confirm', controller.confirmAnswer);
attemptRoutes.post('/:kind/:attemptId/submit', controller.submitAttempt);
attemptRoutes.post('/:kind/:attemptId/events', controller.recordFocus);
