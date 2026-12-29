import { conflict, notFound, unauthorized } from '../errors/httpError';
import { errorHandler } from '../middleware/errorHandler';

describe('errorHandler', () => {
  it('returns a JSON response for Error instances', () => {
    const req = {} as any;
    const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() } as any;
    const next = jest.fn();

    errorHandler(new Error('boom'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ message: 'Internal server error.' });
  });

  it('falls through when headers have already been sent', () => {
    const req = {} as any;
    const res = { headersSent: true, status: jest.fn().mockReturnThis(), json: jest.fn() } as any;
    const next = jest.fn();

    errorHandler(new Error('boom'), req, res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it.each([
    [unauthorized('Invalid credentials.', 'INVALID_CREDENTIALS'), 401],
    [notFound('Todo not found.', 'TODO_NOT_FOUND'), 404],
    [conflict('Email already registered.', 'EMAIL_TAKEN'), 409],
  ])('maps HttpError %# to its status with code and message', (error, status) => {
    const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() } as any;

    errorHandler(error, {} as any, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({ code: error.code, message: error.message });
  });

  it('returns 400 for malformed JSON bodies', () => {
    const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() } as any;
    const error = Object.assign(new SyntaxError('Unexpected token'), { type: 'entity.parse.failed' });

    errorHandler(error, {} as any, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: 'Malformed JSON body.' });
  });

  it.each([
    Object.assign(new Error("Can't reach database server at `db:5432`"), { name: 'PrismaClientInitializationError', errorCode: 'P1001' }),
    Object.assign(new Error('Timed out fetching a new connection'), { code: 'P1001' }),
  ])('returns 503 DATABASE_UNAVAILABLE when the database cannot be reached (%#)', (error) => {
    const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() } as any;

    errorHandler(error, {} as any, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable.' });
  });
});
