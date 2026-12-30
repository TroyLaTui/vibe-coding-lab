import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { notFound } from '../errors/httpError';
import { assignmentAttemptAdapter, FieldError } from '../services/assignmentService';
import { AttemptEngine, Reply } from '../services/attemptEngine';
import { bossAttemptAdapter } from '../services/bossService';
import { levelAttemptAdapter } from '../services/levelAttemptService';
import { confirmSchema, draftSchema, focusSchema } from '../validators/assignmentValidators';

const engines: Record<string, AttemptEngine> = {
  level: new AttemptEngine(levelAttemptAdapter),
  boss: new AttemptEngine(bossAttemptAdapter),
  assignment: new AttemptEngine(assignmentAttemptAdapter),
};

/** Shared by the attempt, assignment, class and profile endpoints. */
export function sendError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.filter(part => part !== 'assignment').join('.')] ??= issue.message;
    return res.status(400).json({ code: 'INVALID_INPUT', message: 'Hãy kiểm tra lại thông tin.', fields });
  }
  if (error instanceof FieldError) return res.status(error.status).json({ code: error.code, message: error.message, fields: error.fields });
  return next(error);
}

const handle = (action: (engine: AttemptEngine, userId: string, attemptId: string, req: Request) => Promise<Reply>) =>
  async (req: Request<{ kind: string; attemptId: string }>, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const engine = Object.prototype.hasOwnProperty.call(engines, req.params.kind) ? engines[req.params.kind] : null;
      if (!engine) throw notFound('Không tìm thấy lượt làm bài này.', 'ATTEMPT_NOT_FOUND');
      const { status, body } = await action(engine, req.user!.id, req.params.attemptId, req as unknown as Request);
      return res.status(status).json(body);
    } catch (error) {
      return sendError(error, res, next);
    }
  };

export const getAttempt = handle((engine, user, id) => engine.get(user, id));
export const saveDraft = handle((engine, user, id, req) => engine.saveDraft(user, id, draftSchema.parse(req.body)));
export const confirmAnswer = handle((engine, user, id, req) => engine.confirm(user, id, confirmSchema.parse(req.body)));
export const submitAttempt = handle((engine, user, id, req) => engine.submit(user, id, { allowBlank: req.body?.allowBlank === true }));
export const recordFocus = handle((engine, user, id, req) => engine.recordFocus(user, id, focusSchema.parse(req.body)));
