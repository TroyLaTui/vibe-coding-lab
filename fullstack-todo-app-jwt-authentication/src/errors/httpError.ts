/**
 * An error whose HTTP status is known where it is thrown.
 * errorHandler turns it into `{ code, message }` with that status.
 */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

export const unauthorized = (message = 'Unauthorized.', code = 'UNAUTHORIZED') =>
  new HttpError(401, code, message);

export const notFound = (message = 'Not found.', code = 'NOT_FOUND') =>
  new HttpError(404, code, message);

export const conflict = (message = 'Conflict.', code = 'CONFLICT') =>
  new HttpError(409, code, message);
