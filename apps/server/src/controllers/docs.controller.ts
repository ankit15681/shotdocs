// Documents and their version history.
import type { Request, Response } from 'express';
import type { DocFull } from '@shotdocs/shared';
import * as documents from '../models/document.model.ts';
import * as versions from '../models/version.model.ts';
import { broadcast } from '../services/events.service.ts';
import { HttpError, NotFoundError } from '../utils/errors.ts';

type IdParams = { id: string };
type VersionParams = { id: string; vid: string };

/** Tells every open tab a document has a new revision. `clientId` lets the saving tab ignore its own event. */
function announceSaved(d: DocFull, clientId: unknown) {
  broadcast('doc-saved', { id: d.id, rev: d.rev, title: d.title, updatedAt: d.updatedAt, clientId });
}

function requireNumber(value: unknown, name: string): number {
  if (typeof value !== 'number') throw new HttpError(400, `${name} required`);
  return value;
}

export function listDocs(_req: Request, res: Response) {
  res.json(documents.listDocs());
}

export function createDoc(req: Request, res: Response) {
  const markdown = typeof req.body?.markdown === 'string' ? req.body.markdown : '# Untitled\n\n';
  const doc = documents.createDoc(markdown);
  broadcast('docs', { id: doc.id });
  res.status(201).json(doc);
}

export function getDoc(req: Request<IdParams>, res: Response) {
  const doc = documents.getDoc(req.params.id);
  if (!doc) throw new NotFoundError();
  res.json(doc);
}

/** Saves only if nobody else saved since `baseRev`; otherwise 409 with the current text. */
export function saveDoc(req: Request<IdParams>, res: Response) {
  const { markdown, baseRev, clientId } = req.body ?? {};
  if (typeof markdown !== 'string') throw new HttpError(400, 'markdown required');
  const doc = documents.saveDoc(req.params.id, markdown, requireNumber(baseRev, 'baseRev'));
  announceSaved(doc, clientId);
  res.json({ id: doc.id, rev: doc.rev, title: doc.title, updatedAt: doc.updatedAt });
}

export function deleteDoc(req: Request<IdParams>, res: Response) {
  if (!documents.deleteDoc(req.params.id)) throw new NotFoundError();
  broadcast('docs', { id: req.params.id });
  res.status(204).end();
}

export function listVersions(req: Request<IdParams>, res: Response) {
  res.json(versions.listVersions(req.params.id));
}

export function getVersion(req: Request<VersionParams>, res: Response) {
  const version = versions.getVersion(req.params.id, Number(req.params.vid));
  if (!version) throw new NotFoundError();
  res.json(version);
}

export function restoreVersion(req: Request<VersionParams>, res: Response) {
  const doc = documents.restoreVersion(req.params.id, Number(req.params.vid), requireNumber(req.body?.baseRev, 'baseRev'));
  announceSaved(doc, req.body?.clientId);
  res.json(doc);
}
