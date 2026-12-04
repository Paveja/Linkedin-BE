import type { Request, Response } from 'express';
import type { ZodError } from 'zod';

export function sendValidationError(response: Response, error: ZodError): void {
  response.status(400).json({
    error: 'Check the highlighted fields and try again.',
    fields: error.flatten().fieldErrors,
  });
}

export function getUserId(response: Response): number | null {
  const userId: unknown = response.locals.userId;
  return typeof userId === 'number' ? userId : null;
}

export function isSameOrigin(request: Request, allowedOrigin: string): boolean {
  const origin = request.get('origin');
  const fetchSite = request.get('sec-fetch-site');
  return (!origin || origin === allowedOrigin) && fetchSite !== 'cross-site';
}

export function sendNotFound(response: Response): void {
  response.status(404).json({ error: 'That record was not found.' });
}
