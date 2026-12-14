// Images and their revisions in the database. The original files are handled by
// services/image-storage.service.ts; this file only reads and writes rows.
import type { ImageEdits, ImageMeta, ImageRevision } from '@shotdocs/shared';
import { db, now, tx } from '../db/index.ts';

/** One uploaded image. The original file is stored once per content hash: `<sha256>.<ext>`. */
export type ImageRow = { id: string; name: string; sha256: string; ext: string; mime: string; width: number; height: number; created_at: string };
type RevisionRow = { image_id: string; rev: number; edits: string; created_at: string };

const q = {
  insert: db.prepare('INSERT INTO images (id, name, sha256, ext, mime, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
  get: db.prepare('SELECT * FROM images WHERE id = ?'),
  insertRevision: db.prepare('INSERT INTO image_revisions (image_id, rev, edits, created_at) VALUES (?, ?, ?, ?)'),
  getRevision: db.prepare('SELECT * FROM image_revisions WHERE image_id = ? AND rev = ?'),
  lastRevision: db.prepare('SELECT COALESCE(MAX(rev), 0) AS rev FROM image_revisions WHERE image_id = ?'),
};

const toMeta = (r: ImageRow): ImageMeta => ({ id: r.id, name: r.name, width: r.width, height: r.height, mime: r.mime });

const toRevision = (r: RevisionRow): ImageRevision => ({ imageId: r.image_id, rev: r.rev, edits: JSON.parse(r.edits) as ImageEdits, createdAt: r.created_at });

/** Adds an image with revision 1 holding `edits`. */
export function createImage(image: Omit<ImageRow, 'created_at'>, edits: ImageEdits) {
  const t = now();
  tx(() => {
    q.insert.run(image.id, image.name, image.sha256, image.ext, image.mime, image.width, image.height, t);
    q.insertRevision.run(image.id, 1, JSON.stringify(edits), t);
  });
}

export function getImageRow(id: string): ImageRow | null {
  return (q.get.get(id) as ImageRow | undefined) ?? null;
}

export function getImage(id: string): ImageMeta | null {
  const r = getImageRow(id);
  return r ? toMeta(r) : null;
}

export function imageName(id: string): string | null {
  return getImageRow(id)?.name ?? null;
}

export function getRevision(id: string, rev: number): ImageRevision | null {
  const r = q.getRevision.get(id, rev) as RevisionRow | undefined;
  return r ? toRevision(r) : null;
}

export function revisionCount(id: string): number {
  return (q.lastRevision.get(id) as { rev: number }).rev;
}

/** Saves a new, immutable revision with the next number. */
export function addRevision(id: string, edits: ImageEdits): ImageRevision {
  return tx(() => {
    const rev = revisionCount(id) + 1;
    const createdAt = now();
    q.insertRevision.run(id, rev, JSON.stringify(edits), createdAt);
    return { imageId: id, rev, edits, createdAt };
  });
}
