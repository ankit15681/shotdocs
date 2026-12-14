// Endpoints that are not a resource: the live event stream, and the page Chrome prints.
import type { Request, Response } from 'express';
import { subscribe } from '../services/events.service.ts';
import { printPageHtml } from '../services/export/pdf-renderer.ts';

/** Opens a Server-Sent Events stream for one browser tab. */
export function events(_req: Request, res: Response) {
  subscribe(res);
}

/** The HTML headless Chrome prints to PDF. Each token is single-use. */
export function printPage(req: Request<{ token: string }>, res: Response) {
  const html = printPageHtml(req.params.token);
  if (!html) {
    res.status(404).end();
    return;
  }
  res.type('html').send(html);
}
