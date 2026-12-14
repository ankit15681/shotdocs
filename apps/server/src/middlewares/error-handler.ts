// Turns any error thrown by a route into a JSON response. Express 5 passes errors from
// async handlers here too, so controllers simply throw.
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ConflictError, HttpError } from '../utils/errors.ts';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // A 409 carries the current document, so the client can offer "keep mine / load theirs".
  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message, current: err.current });
    return;
  }
  if (err instanceof multer.MulterError) {
    res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.message });
    return;
  }
  // HttpError, and Express's own errors (bad JSON, body too large), carry a status.
  const status = err instanceof HttpError ? err.status : ((err as { status?: number })?.status ?? 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err instanceof Error ? err.message : 'Server error' });
}
