// Errors that carry an HTTP status. Store and service code throws these; the API's
// error handler (routes/index.ts) turns them into responses.
import type { DocFull } from '@shotdocs/shared';

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class NotFoundError extends HttpError {
  constructor(what = 'Not found') {
    super(404, what);
  }
}

/** A save or restore was based on an old revision. Carries the current document so the client can decide. */
export class ConflictError extends HttpError {
  readonly current: DocFull;
  constructor(current: DocFull) {
    super(409, 'Document changed since your last save');
    this.current = current;
  }
}
