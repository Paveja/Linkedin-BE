import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createTestContext, registerMember, WEB_ORIGIN } from './helpers.js';

test('persists posts, paginates the feed, and restricts edits and deletes to the author', async () => {
  const { database, app } = createTestContext();
  try {
    const author = request.agent(app);
    const otherMember = request.agent(app);
    await registerMember(author, 'Avery Chen', 'avery@example.com').expect(201);
    await registerMember(otherMember, 'Jordan Rivera', 'jordan@example.com').expect(201);

    const firstPost = await author
      .post('/api/posts')
      .set('Origin', 'http://localhost:3000')
      .send({ body: 'Design systems make collaboration easier.' })
      .expect(201);
    const secondPost = await author
      .post('/api/posts')
      .set('Origin', 'http://localhost:3000')
      .send({ body: 'A second professional update.' })
      .expect(201);

    const storedFeed = await author.get('/api/posts?page=1&limit=1').expect(200);
    assert.equal(storedFeed.body.total, 2);
    assert.equal(storedFeed.body.items.length, 1);
    assert.equal(storedFeed.body.pages, 2);
    assert.equal(storedFeed.body.items[0].author.name, 'Avery Chen');

    await author
      .put(`/api/posts/${firstPost.body.post.id}`)
      .set('Origin', 'http://localhost:3000')
      .send({ body: 'Updated professional update.' })
      .expect(200);

    await otherMember
      .put(`/api/posts/${firstPost.body.post.id}`)
      .set('Origin', 'http://localhost:3000')
      .send({ body: 'Not the author.' })
      .expect(404);
    await otherMember
      .delete(`/api/posts/${firstPost.body.post.id}`)
      .set('Origin', 'http://localhost:3000')
      .expect(404);

    await author
      .delete(`/api/posts/${secondPost.body.post.id}`)
      .set('Origin', 'http://localhost:3000')
      .expect(204);
    const remainingPosts = await author.get('/api/posts').expect(200);
    assert.equal(remainingPosts.body.total, 1);
    assert.equal(remainingPosts.body.items[0].body, 'Updated professional update.');
  } finally {
    database.close();
  }
});

test('rejects invalid posts and pagination parameters', async () => {
  const { database, app } = createTestContext();
  try {
    const member = request.agent(app);
    await registerMember(member, 'Avery Chen', 'avery@example.com').expect(201);

    await member
      .post('/api/posts')
      .set('Origin', 'http://localhost:3000')
      .send({ body: '   ' })
      .expect(400);
    await member.get('/api/posts?page=0').expect(400);
    await member.get('/api/posts?limit=1000').expect(400);
  } finally {
    database.close();
  }
});

test('rejects feed access and post mutations without a session', async () => {
  const { database, app } = createTestContext();
  try {
    await request(app).get('/api/posts').expect(401);
    await request(app)
      .post('/api/posts')
      .set('Origin', WEB_ORIGIN)
      .send({ body: 'Unauthenticated post.' })
      .expect(401);
    await request(app)
      .put('/api/posts/1')
      .set('Origin', WEB_ORIGIN)
      .send({ body: 'Unauthenticated edit.' })
      .expect(401);
    await request(app).delete('/api/posts/1').set('Origin', WEB_ORIGIN).expect(401);
  } finally {
    database.close();
  }
});
