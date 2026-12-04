import request from 'supertest';
import { createApp } from '../app.js';
import { createDatabase } from '../db/index.js';

export const WEB_ORIGIN = 'http://localhost:3000';

export function createTestContext() {
  const database = createDatabase(':memory:');
  const app = createApp({ database, webOrigin: WEB_ORIGIN });
  return { database, app };
}

export function registerMember(
  client: ReturnType<typeof request.agent>,
  name: string,
  email: string,
) {
  return client
    .post('/api/auth/register')
    .set('Origin', WEB_ORIGIN)
    .send({ email, password: 'professional-password-2026', name });
}
