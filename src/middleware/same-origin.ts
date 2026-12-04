import type { RequestHandler } from 'express';
import { isSameOrigin } from '../lib/http.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function sameOriginOnly(allowedOrigin: string): RequestHandler {
  return (request, response, next) => {
    if (SAFE_METHODS.has(request.method)) {
      next();
      return;
    }

    if (!isSameOrigin(request, allowedOrigin)) {
      response.status(403).json({ error: 'This request was blocked.' });
      return;
    }

    next();
  };
}
