import { Router } from 'express';
import type { AppDatabase } from '../db/index.js';
import { posts } from '../db/schema.js';
import { deleteOwnedPost, getPostById, listPosts, updateOwnedPost } from '../lib/posts.js';
import { getUserId, sendNotFound, sendValidationError } from '../lib/http.js';
import { requireSession } from '../lib/sessions.js';
import { paginationSchema, postIdSchema, postSchema } from '../lib/validation.js';

export function createPostsRouter(db: AppDatabase) {
  const router = Router();
  router.use(requireSession(db));

  router.get('/', (request, response) => {
    const parsed = paginationSchema.safeParse(request.query);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    response.json(listPosts(db, parsed.data.page, parsed.data.limit));
  });

  router.post('/', (request, response) => {
    const parsed = postSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const authorId = getUserId(response);
    if (authorId === null) {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }

    const now = Date.now();
    const created = db
      .insert(posts)
      .values({ authorId, body: parsed.data.body, createdAt: now, updatedAt: now })
      .returning({ id: posts.id })
      .get();
    const post = getPostById(db, created.id);
    response.status(201).json({ post });
  });

  router.put('/:postId', (request, response) => {
    const postId = postIdSchema.safeParse(request.params.postId);
    const parsed = postSchema.safeParse(request.body);
    if (!postId.success) {
      sendValidationError(response, postId.error);
      return;
    }
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const authorId = getUserId(response);
    if (authorId === null) {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }
    if (!updateOwnedPost(db, postId.data, authorId, parsed.data.body)) {
      sendNotFound(response);
      return;
    }
    response.json({ post: getPostById(db, postId.data) });
  });

  router.delete('/:postId', (request, response) => {
    const parsed = postIdSchema.safeParse(request.params.postId);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const authorId = getUserId(response);
    if (authorId === null) {
      response.status(401).json({ error: 'Sign in to continue.' });
      return;
    }
    if (!deleteOwnedPost(db, parsed.data, authorId)) {
      sendNotFound(response);
      return;
    }
    response.status(204).end();
  });

  return router;
}
