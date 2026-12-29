import { rateLimit } from 'express-rate-limit';

export interface AuthRateLimitOptions {
  /** Requests allowed per IP in one window. */
  limit?: number;
  windowMs?: number;
  /** Turn the limiter off (the Jest suite logs in many times from one IP). */
  disabled?: boolean;
}

/**
 * Brute-force protection for the credential endpoints.
 * The store is in memory: on Vercel each instance counts on its own, so this is a
 * per-instance cap, not a global one. Put a limit at the proxy too for real traffic.
 */
export function createAuthRateLimiter({
  // Strict in production; generous locally so manual testing does not lock you out.
  limit = Number(process.env.AUTH_RATE_LIMIT_MAX ?? (process.env.NODE_ENV === 'production' ? 10 : 100)),
  windowMs = 15 * 60 * 1000,
  disabled = process.env.NODE_ENV === 'test',
}: AuthRateLimitOptions = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => disabled,
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).json({
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many attempts. Please try again later.',
      });
    },
  });
}

/** Stops guessing of class codes. Counted per account, since a whole class shares one IP. */
export function createUserRateLimiter({ limit = 20, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: req => req.user!.id,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).json({ code: 'TOO_MANY_REQUESTS', message: 'Em thử hơi nhiều lần rồi. Hãy đợi ít phút nhé.' });
    },
  });
}
