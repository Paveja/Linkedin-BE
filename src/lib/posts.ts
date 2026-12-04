import { and, count, desc, eq } from 'drizzle-orm';
import type { AppDatabase } from '../db/index.js';
import { posts, profiles } from '../db/schema.js';

export function getPostById(db: AppDatabase, postId: number) {
  return db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      author: {
        id: posts.authorId,
        name: profiles.name,
        headline: profiles.headline,
      },
    })
    .from(posts)
    .innerJoin(profiles, eq(posts.authorId, profiles.userId))
    .where(eq(posts.id, postId))
    .get();
}

export function listPosts(db: AppDatabase, page: number, limit: number) {
  const total = db.select({ total: count() }).from(posts).get()?.total ?? 0;
  const items = db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      author: {
        id: posts.authorId,
        name: profiles.name,
        headline: profiles.headline,
      },
    })
    .from(posts)
    .innerJoin(profiles, eq(posts.authorId, profiles.userId))
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit)
    .offset((page - 1) * limit)
    .all();

  return { items, page, limit, total, pages: Math.ceil(total / limit) };
}

export function updateOwnedPost(
  db: AppDatabase,
  postId: number,
  authorId: number,
  body: string,
): boolean {
  return (
    db
      .update(posts)
      .set({ body, updatedAt: Date.now() })
      .where(and(eq(posts.id, postId), eq(posts.authorId, authorId)))
      .run().changes > 0
  );
}

export function deleteOwnedPost(db: AppDatabase, postId: number, authorId: number): boolean {
  return (
    db
      .delete(posts)
      .where(and(eq(posts.id, postId), eq(posts.authorId, authorId)))
      .run().changes > 0
  );
}
