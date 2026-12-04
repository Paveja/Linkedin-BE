import { createHash, randomBytes } from 'node:crypto';
import { and, eq, lte } from 'drizzle-orm';
import type { RequestHandler, Response } from 'express';
import type { AppDatabase } from '../db/index.js';
import { sessions } from '../db/schema.js';

export const SESSION_COOKIE = 'professional_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createSession(
  db: AppDatabase,
  userId: number,
  response: Response,
  secure: boolean,
): void {
  const now = Date.now();
  db.delete(sessions).where(lte(sessions.expiresAt, now)).run();
  const token = randomBytes(32).toString('base64url');
  db.insert(sessions)
    .values({
      userId,
      tokenHash: hashSessionToken(token),
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    })
    .run();

  response.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(response: Response, secure: boolean): void {
  response.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
  });
}

export function requireSession(db: AppDatabase): RequestHandler {
  return (request, response, next) => {
    const token: unknown = request.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string') {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }

    const session = db
      .select({ userId: sessions.userId, expiresAt: sessions.expiresAt })
      .from(sessions)
      .where(eq(sessions.tokenHash, hashSessionToken(token)))
      .get();

    if (!session || session.expiresAt <= Date.now()) {
      if (session) {
        db.delete(sessions)
          .where(and(eq(sessions.userId, session.userId), lte(sessions.expiresAt, Date.now())))
          .run();
      }
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }

    response.locals.userId = session.userId;
    next();
  };
}
