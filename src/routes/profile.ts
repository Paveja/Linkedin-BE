import { eq } from 'drizzle-orm';
import { Router } from 'express';
import type { AppDatabase } from '../db/index.js';
import { profiles } from '../db/schema.js';
import { getUserId, sendValidationError } from '../lib/http.js';
import { requireSession } from '../lib/sessions.js';
import { profileSchema } from '../lib/validation.js';

export function createProfileRouter(db: AppDatabase) {
  const router = Router();
  router.use(requireSession(db));

  router.get('/', (_request, response) => {
    const userId = getUserId(response);
    if (userId === null) {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }

    const profile = db.select().from(profiles).where(eq(profiles.userId, userId)).get();
    if (!profile) {
      response.status(404).json({ error: 'Profile not found.' });
      return;
    }
    response.json({ profile });
  });

  router.put('/', (request, response) => {
    const parsed = profileSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }

    const userId = getUserId(response);
    if (userId === null) {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }

    const updatedAt = Date.now();
    db.update(profiles)
      .set({ ...parsed.data, updatedAt })
      .where(eq(profiles.userId, userId))
      .run();

    const profile = db.select().from(profiles).where(eq(profiles.userId, userId)).get();
    if (!profile) {
      response.status(404).json({ error: 'Profile not found.' });
      return;
    }
    response.json({ profile });
  });

  return router;
}
