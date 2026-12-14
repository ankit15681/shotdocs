// Documents in the database. Every change goes through a revision check: a save or
// restore based on an old revision throws ConflictError instead of overwriting.
import type { DocFull, DocSummary, VersionKind } from '@shotdocs/shared';
import { db, now, tx } from '../db/index.ts';
import { ConflictError, NotFoundError } from '../utils/errors.ts';
import { newId } from '../utils/ids.ts';
import { imageRefs, titleFromMarkdown } from '../utils/markdown.ts';
import { imageName } from './image.model.ts';
import { addVersion, getVersion, recordTextSave } from './version.model.ts';

type DocRow = { id: string; title: string; markdown: string; rev: number; created_at: string; updated_at: string };

const q = {
  list: db.prepare('SELECT id, title, rev, updated_at, markdown FROM documents ORDER BY created_at ASC'),
  get: db.prepare('SELECT * FROM documents WHERE id = ?'),
  insert: db.prepare('INSERT INTO documents (id, title, markdown, rev, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)'),
  update: db.prepare('UPDATE documents SET title = ?, markdown = ?, rev = rev + 1, updated_at = ? WHERE id = ? AND rev = ?'),
  delete: db.prepare('DELETE FROM documents WHERE id = ?'),
  count: db.prepare('SELECT COUNT(*) AS n FROM documents'),
};

const toFull = (r: DocRow): DocFull => ({ id: r.id, title: r.title, markdown: r.markdown, rev: r.rev, updatedAt: r.updated_at });

export function listDocs(): DocSummary[] {
  return (q.list.all() as DocRow[]).map((r) => ({ id: r.id, title: r.title, rev: r.rev, updatedAt: r.updated_at, images: imageRefs(r.markdown).length }));
}

export function docCount(): number {
  return (q.count.get() as { n: number }).n;
}

export function getDoc(id: string): DocFull | null {
  const r = q.get.get(id) as DocRow | undefined;
  return r ? toFull(r) : null;
}

export function createDoc(markdown: string, kind: VersionKind = 'create', label = 'Created'): DocFull {
  const id = newId('doc');
  const t = now();
  const title = titleFromMarkdown(markdown);
  tx(() => {
    q.insert.run(id, title, markdown, t, t);
    addVersion(id, kind, title, label, markdown, t);
  });
  return getDoc(id)!;
}

export function deleteDoc(id: string): boolean {
  return q.delete.run(id).changes > 0;
}

/** Saves if nobody else saved since `baseRev`. An image edit gets a version of its own; text edits are grouped. */
export function saveDoc(id: string, markdown: string, baseRev: number): DocFull {
  return tx(() => {
    const current = currentAt(id, baseRev);
    if (current.markdown === markdown) return toFull(current);
    const t = now();
    const title = titleFromMarkdown(markdown);
    q.update.run(title, markdown, t, id, baseRev);
    const imageChange = describeImageChange(current.markdown, markdown);
    if (imageChange) addVersion(id, 'image', title, imageChange, markdown, t);
    else recordTextSave(id, title, markdown, t);
    return toFull(q.get.get(id) as DocRow);
  });
}

/** Restoring adds a new version, so the state before the restore stays in history and the restore can be undone. */
export function restoreVersion(docId: string, versionId: number, baseRev: number): DocFull {
  return tx(() => {
    currentAt(docId, baseRev);
    const v = getVersion(docId, versionId);
    if (!v) throw new NotFoundError('Version not found');
    const t = now();
    const title = titleFromMarkdown(v.markdown);
    q.update.run(title, v.markdown, t, docId, baseRev);
    addVersion(docId, 'restore', title, `Restored version from ${v.endedAt}`, v.markdown, t);
    return toFull(q.get.get(docId) as DocRow);
  });
}

/** The document, if it is still at `baseRev`. */
function currentAt(id: string, baseRev: number): DocRow {
  const current = q.get.get(id) as DocRow | undefined;
  if (!current) throw new NotFoundError();
  if (current.rev !== baseRev) throw new ConflictError(toFull(current));
  return current;
}

/**
 * A history label when a save changed which image revisions the document links to:
 * "Edited x.png" for a new revision of an image already there, "Added x.png" for a new one.
 * Null when only text changed.
 */
function describeImageChange(before: string, after: string): string | null {
  const oldRefs = imageRefs(before);
  const oldRevisions = new Set(oldRefs.map((r) => `${r.id}/${r.rev}`));
  const oldImages = new Set(oldRefs.map((r) => r.id));
  const newRevisions = imageRefs(after).filter((r) => !oldRevisions.has(`${r.id}/${r.rev}`));
  if (!newRevisions.length) return null;
  const edited = newRevisions.find((r) => oldImages.has(r.id));
  if (edited) return `Edited ${imageName(edited.id) ?? 'screenshot'}`;
  return `Added ${imageName(newRevisions[0].id) ?? 'image'}`;
}
