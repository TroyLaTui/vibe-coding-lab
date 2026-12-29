import { CookieOptions } from 'express';

/** JWT session length; the cookie lives exactly as long as the token. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const JWT_ALGORITHM = 'HS256' as const;
export const BCRYPT_COST = 12;

/** Options for the httpOnly `token` cookie (also used, without maxAge, to clear it). */
export function sessionCookieOptions({ withMaxAge = true } = {}): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    ...(withMaxAge ? { maxAge: SESSION_TTL_MS } : {}),
  };
}
