import express from 'express';
import request from 'supertest';
import { createAuthRateLimiter } from '../middleware/rateLimit';

const makeApp = (options: Parameters<typeof createAuthRateLimiter>[0]) => {
  const app = express();
  app.post('/login', createAuthRateLimiter(options), (_req, res) => res.status(200).json({ ok: true }));
  return app;
};

describe('createAuthRateLimiter', () => {
  it('returns 429 with TOO_MANY_REQUESTS after the limit', async () => {
    const app = makeApp({ limit: 2, windowMs: 60_000, disabled: false });

    await request(app).post('/login').expect(200);
    await request(app).post('/login').expect(200);
    const res = await request(app).post('/login').expect(429);

    expect(res.body).toEqual({ code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please try again later.' });
    expect(res.headers['ratelimit-policy'] ?? res.headers['ratelimit']).toBeDefined();
  });

  it('lets every request through when disabled', async () => {
    const app = makeApp({ limit: 1, windowMs: 60_000, disabled: true });

    await request(app).post('/login').expect(200);
    await request(app).post('/login').expect(200);
  });

  it('is disabled by default under Jest (NODE_ENV=test)', async () => {
    const app = makeApp({ limit: 1, windowMs: 60_000 });

    await request(app).post('/login').expect(200);
    await request(app).post('/login').expect(200);
  });
});
