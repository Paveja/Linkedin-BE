import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { sessions } from '../db/schema.js';
import { createTestContext, registerMember, WEB_ORIGIN } from './helpers.js';

test('registers a member, creates a session, and reads the persisted profile', async () => {
  const { database, app } = createTestContext();
  try {
    const memberAgent = request.agent(app);
    const registration = await registerMember(memberAgent, 'Avery Chen', 'avery@example.com');

    assert.equal(registration.status, 201);
    assert.equal(registration.body.member.email, 'avery@example.com');
    assert.equal('passwordHash' in registration.body.member, false);
    assert.equal(database.db.select().from(sessions).all().length, 1);

    const profileResponse = await memberAgent.get('/api/profile').expect(200);
    assert.equal(profileResponse.body.profile.name, 'Avery Chen');

    const updateResponse = await memberAgent
      .put('/api/profile')
      .set('Origin', WEB_ORIGIN)
      .send({
        name: 'Avery Chen',
        headline: 'Product designer',
        location: 'Toronto, Canada',
        about: 'Building thoughtful digital products.',
      })
      .expect(200);
    assert.equal(updateResponse.body.profile.headline, 'Product designer');
  } finally {
    database.close();
  }
});

test('rejects duplicate registrations and invalid credentials generically', async () => {
  const { database, app } = createTestContext();
  try {
    const memberAgent = request.agent(app);
    await registerMember(memberAgent, 'Avery Chen', 'avery@example.com').expect(201);

    const duplicate = await request(app)
      .post('/api/auth/register')
      .set('Origin', WEB_ORIGIN)
      .send({
        email: 'avery@example.com',
        password: 'another-password-2026',
        name: 'Another Member',
      })
      .expect(409);
    assert.match(duplicate.body.error, /already exists/i);

    const invalidLogin = await request(app)
      .post('/api/auth/login')
      .set('Origin', WEB_ORIGIN)
      .send({ email: 'avery@example.com', password: 'incorrect-password' })
      .expect(401);
    assert.equal(invalidLogin.body.error, 'Invalid email or password.');

    await request(app)
      .post('/api/auth/login')
      .set('Origin', WEB_ORIGIN)
      .send({ email: 'missing@example.com', password: 'incorrect-password' })
      .expect(401);

    const signedInMember = request.agent(app);
    await signedInMember
      .post('/api/auth/login')
      .set('Origin', WEB_ORIGIN)
      .send({ email: 'avery@example.com', password: 'professional-password-2026' })
      .expect(200);
    await signedInMember.get('/api/auth/me').expect(200);
  } finally {
    database.close();
  }
});

test('blocks unauthenticated profile reads and writes and cross-origin mutations', async () => {
  const { database, app } = createTestContext();
  try {
    await request(app).get('/api/profile').expect(401);
    await request(app)
      .put('/api/profile')
      .set('Origin', WEB_ORIGIN)
      .send({ name: 'Avery Chen', headline: '', location: '', about: '' })
      .expect(401);

    await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://untrusted.example')
      .send({
        email: 'blocked@example.com',
        password: 'professional-password-2026',
        name: 'Blocked Member',
      })
      .expect(403);
  } finally {
    database.close();
  }
});

test('rejects invalid profile updates and revokes sessions on sign-out', async () => {
  const { database, app } = createTestContext();
  try {
    const member = request.agent(app);
    await registerMember(member, 'Avery Chen', 'avery@example.com').expect(201);

    await member
      .put('/api/profile')
      .set('Origin', WEB_ORIGIN)
      .send({ name: 'A', headline: '', location: '', about: '' })
      .expect(400);
    const unchangedProfile = await member.get('/api/profile').expect(200);
    assert.equal(unchangedProfile.body.profile.name, 'Avery Chen');

    await member.post('/api/auth/logout').set('Origin', WEB_ORIGIN).expect(204);
    await member.get('/api/profile').expect(401);
    assert.equal(database.db.select().from(sessions).all().length, 0);
  } finally {
    database.close();
  }
});
