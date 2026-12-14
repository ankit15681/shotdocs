// Lets a request through only if it comes from this machine.
import type { NextFunction, Request, Response } from 'express';

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

export function localOnly(req: Request, res: Response, next: NextFunction) {
  if (LOOPBACK.includes(req.socket.remoteAddress ?? '')) next();
  else res.status(403).end();
}
