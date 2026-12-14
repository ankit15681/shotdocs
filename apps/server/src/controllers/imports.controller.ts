// Import a markdown file together with the images it links to.
import type { Request, Response } from 'express';
import { broadcast } from '../services/events.service.ts';
import { importMarkdown } from '../services/import.service.ts';
import { HttpError } from '../utils/errors.ts';

export async function importDoc(req: Request, res: Response) {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const md = files?.markdown?.[0];
  if (!md) throw new HttpError(400, 'markdown file required');
  // Each image's file name is the markdown link it was matched to (e.g. images/a.png). Multer reads names as latin1.
  const images = (files?.images ?? []).map((f) => ({ name: Buffer.from(f.originalname, 'latin1').toString('utf8'), data: f.buffer }));
  const result = await importMarkdown(md.buffer.toString('utf8'), images);
  broadcast('docs', { id: result.docId });
  res.status(201).json(result);
}
