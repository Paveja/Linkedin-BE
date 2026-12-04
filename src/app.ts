import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import type { DatabaseContext } from './db/index.js';
import { sameOriginOnly } from './middleware/same-origin.js';
import { createAuthRouter } from './routes/auth.js';
import { createPostsRouter } from './routes/posts.js';
import { createProfileRouter } from './routes/profile.js';

export type AppOptions = {
  database: DatabaseContext;
  webOrigin: string;
  secureCookies?: boolean;
};

export function createApp({ database, webOrigin, secureCookies = false }: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: webOrigin, credentials: true }));
  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());

  app.use(sameOriginOnly(webOrigin));

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use('/api/auth', createAuthRouter(database.db, secureCookies));
  app.use('/api/profile', createProfileRouter(database.db));
  app.use('/api/posts', createPostsRouter(database.db));

  app.use((_request, response) => {
    response.status(404).json({ error: 'Route not found.' });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, next) => {
    void next;
    console.error('Unhandled API error:', error);
    if (response.headersSent) return;
    if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
      response.status(400).json({ error: 'Request body must be valid JSON.' });
      return;
    }
    response.status(500).json({ error: 'Something went wrong. Please try again.' });
  };
  app.use(errorHandler);
  return app;
}
