import { compare, hash, hashSync } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import type { AppDatabase } from '../db/index.js';
import { profiles, sessions, users } from '../db/schema.js';
import { sendValidationError, getUserId } from '../lib/http.js';
import {
  clearSessionCookie,
  createSession,
  hashSessionToken,
  requireSession,
  SESSION_COOKIE,
} from '../lib/sessions.js';
import { loginSchema, registerSchema } from '../lib/validation.js';

const DUMMY_PASSWORD_HASH = hashSync('not-a-real-password', 10);

function publicMember(db: AppDatabase, userId: number) {
  return db
    .select({
      id: users.id,
      email: users.email,
      name: profiles.name,
      headline: profiles.headline,
      location: profiles.location,
      about: profiles.about,
    })
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, userId))
    .get();
}

export function createAuthRouter(db: AppDatabase, secureCookies: boolean) {
  const router = Router();

  router.post('/register', async (request, response) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hash(parsed.data.password, 10);
    const now = Date.now();

    try {
      const member = db.transaction((transaction) => {
        const createdUser = transaction
          .insert(users)
          .values({ email, passwordHash, createdAt: now })
          .returning({ id: users.id })
          .get();
        transaction
          .insert(profiles)
          .values({
            userId: createdUser.id,
            name: parsed.data.name,
            updatedAt: now,
          })
          .run();
        return createdUser;
      });
      createSession(db, member.id, response, secureCookies);
      response.status(201).json({ member: publicMember(db, member.id) });
    } catch (error) {
      if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
        response.status(409).json({ error: 'An account with that email already exists.' });
        return;
      }
      throw error;
    }
  });

  router.post('/login', async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const account = db.select().from(users).where(eq(users.email, email)).get();
    const passwordMatches = await compare(
      parsed.data.password,
      account?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!account || !passwordMatches) {
      response.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    createSession(db, account.id, response, secureCookies);
    response.json({ member: publicMember(db, account.id) });
  });

  router.post('/logout', (request, response) => {
    const token: unknown = request.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') {
      db.delete(sessions)
        .where(eq(sessions.tokenHash, hashSessionToken(token)))
        .run();
    }
    clearSessionCookie(response, secureCookies);
    response.status(204).end();
  });

  router.get('/me', requireSession(db), (_request, response) => {
    const userId = getUserId(response);
    if (userId === null) {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }
    const member = publicMember(db, userId);
    if (!member) {
      response.status(404).json({ error: 'Profile not found.' });
      return;
    }
    response.json({ member });
  });

  return router;
}
