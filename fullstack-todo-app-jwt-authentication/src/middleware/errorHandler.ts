import { NextFunction, Request, Response } from 'express';
import { HttpError } from '../errors/httpError';

export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ code: err.code, message: err.message });
  }

  if (err instanceof Error && 'type' in err && err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request body is too large.' });
  }

  if (err instanceof SyntaxError && 'type' in err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Malformed JSON body.' });
  }

  if (isDatabaseUnavailable(err)) {
    return res.status(503).json({ code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable.' });
  }

  return res.status(500).json({ message: 'Internal server error.' });
}

// Prisma cannot reach the database (wrong host/port, server down, timeout).
const unreachableCodes = new Set(['P1000', 'P1001', 'P1002', 'P1003', 'P1017']);
function isDatabaseUnavailable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'PrismaClientInitializationError') return true;
  const code = (err as Error & { code?: unknown; errorCode?: unknown }).code ?? (err as Error & { errorCode?: unknown }).errorCode;
  return typeof code === 'string' && unreachableCodes.has(code);
}
