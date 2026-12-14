// PDF exports: start one, list them, retry, download. Progress goes out over /api/events.
import fs from 'node:fs';
import type { Request, Response } from 'express';
import * as documents from '../models/document.model.ts';
import { enqueueExport, getJob, listJobs, pdfPath, retryExport } from '../services/export/queue.ts';
import { NotFoundError } from '../utils/errors.ts';
import { titleFromMarkdown } from '../utils/markdown.ts';

type IdParams = { id: string };

/** A safe download name from the document title. */
const fileName = (title: string) =>
  title
    .replace(/[^\w\s.-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80) || 'document';

export function startExport(req: Request<IdParams>, res: Response) {
  const doc = documents.getDoc(req.params.id);
  if (!doc) throw new NotFoundError();
  // Export exactly what the person sees now, which may be ahead of the last save.
  const markdown = typeof req.body?.markdown === 'string' ? req.body.markdown : doc.markdown;
  // force=true skips the cache and renders again (used by the determinism check).
  res.status(202).json(enqueueExport(doc.id, titleFromMarkdown(markdown), markdown, req.body?.force === true));
}

export function listExports(_req: Request, res: Response) {
  res.json(listJobs());
}

export function retry(req: Request<IdParams>, res: Response) {
  const job = retryExport(req.params.id);
  if (!job) throw new NotFoundError();
  res.json(job);
}

export function download(req: Request<IdParams>, res: Response) {
  const job = getJob(req.params.id);
  if (job?.status !== 'ready') throw new NotFoundError('Export not ready');
  const file = pdfPath(job.hash);
  if (!fs.existsSync(file)) throw new NotFoundError('Export file missing');
  const disposition = req.query.inline ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${disposition}; filename="${fileName(job.title)}.pdf"`);
  res.type('application/pdf').sendFile(file);
}
