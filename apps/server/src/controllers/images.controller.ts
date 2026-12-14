// Image upload, the image variants the app shows, and new revisions from the screenshot editor.
import type { Request, Response } from 'express';
import { imageSrc, sanitizeEdits, type ImageRevisionInfo } from '@shotdocs/shared';
import { SCREEN_WIDTHS } from '../constants.ts';
import * as images from '../models/image.model.ts';
import { addImage, originalPath } from '../services/image-storage.service.ts';
import { baked, flattened } from '../services/image-render.service.ts';
import { HttpError, NotFoundError } from '../utils/errors.ts';

type IdParams = { id: string };
type RevisionParams = { id: string; rev: string };

/** Every variant is addressed by an immutable revision, so browsers may keep it forever. */
function sendImmutable(res: Response, file: string, mime: string) {
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.type(mime).sendFile(file);
}

/** The smallest offered width at least as wide as asked, or 'full'. */
function snapWidth(asked: unknown): number | 'full' {
  if (asked === 'full') return 'full';
  const w = Number(asked) || 1600;
  return SCREEN_WIDTHS.find((s) => s >= w) ?? SCREEN_WIDTHS[SCREEN_WIDTHS.length - 1];
}

export async function uploadImage(req: Request, res: Response) {
  if (!req.file) throw new HttpError(400, 'file required');
  res.status(201).json(await addImage(req.file.buffer, req.file.originalname));
}

/** The untouched original, for the screenshot editor. */
export function getOriginal(req: Request<IdParams>, res: Response) {
  const row = images.getImageRow(req.params.id);
  if (!row) throw new NotFoundError();
  sendImmutable(res, originalPath(row), row.mime);
}

export function getRevisionInfo(req: Request<RevisionParams>, res: Response) {
  const image = images.getImage(req.params.id);
  const revision = images.getRevision(req.params.id, Number(req.params.rev));
  if (!image || !revision) throw new NotFoundError();
  const info: ImageRevisionInfo = { ...revision, image, revCount: images.revisionCount(image.id) };
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.json(info);
}

/** Blur and crop baked in, no vector layer: the document view draws that on top. */
export async function getBase(req: Request<RevisionParams>, res: Response) {
  const out = await baked(req.params.id, Number(req.params.rev), snapWidth(req.query.w));
  sendImmutable(res, out.file, out.mime);
}

/** Everything burned in: what the markdown link shows outside ShotDocs. */
export async function getFlattened(req: Request<RevisionParams>, res: Response) {
  const out = await flattened(req.params.id, Number(req.params.rev));
  sendImmutable(res, out.file, out.mime);
}

export function createRevision(req: Request<IdParams>, res: Response) {
  const image = images.getImage(req.params.id);
  if (!image) throw new NotFoundError();
  const edits = sanitizeEdits(req.body?.edits, image);
  if (!edits) throw new HttpError(400, 'Invalid edits');
  const revision = images.addRevision(image.id, edits);
  res.status(201).json({ ...revision, src: imageSrc(image.id, revision.rev) });
}
