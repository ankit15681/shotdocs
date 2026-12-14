// Version history rows. Each row is a snapshot of a document's markdown. Text saves made
// close together extend the latest snapshot (its ended_at moves forward), so history
// shows editing sessions rather than one entry per keystroke.
import type { VersionKind, VersionSummary } from '@shotdocs/shared';
import { VERSION_MAX_SPAN_MS, VERSION_PAUSE_MS } from '../constants.ts';
import { db } from '../db/index.ts';

type VersionRow = { id: number; doc_id: string; kind: VersionKind; title: string; label: string; markdown: string; created_at: string; ended_at: string };

export type Version = VersionSummary & { markdown: string };

const q = {
  latest: db.prepare('SELECT * FROM versions WHERE doc_id = ? ORDER BY id DESC LIMIT 1'),
  insert: db.prepare('INSERT INTO versions (doc_id, kind, title, label, markdown, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
  extend: db.prepare('UPDATE versions SET markdown = ?, title = ?, ended_at = ? WHERE id = ?'),
  list: db.prepare("SELECT id, doc_id, kind, title, label, created_at, ended_at, '' AS markdown FROM versions WHERE doc_id = ? ORDER BY id DESC LIMIT 200"),
  get: db.prepare('SELECT * FROM versions WHERE doc_id = ? AND id = ?'),
};

const toSummary = (r: VersionRow): VersionSummary => ({
  id: r.id,
  docId: r.doc_id,
  kind: r.kind,
  title: r.title,
  label: r.label,
  createdAt: r.created_at,
  endedAt: r.ended_at,
});

export function listVersions(docId: string): VersionSummary[] {
  return (q.list.all(docId) as VersionRow[]).map(toSummary);
}

export function getVersion(docId: string, versionId: number): Version | null {
  const r = q.get.get(docId, versionId) as VersionRow | undefined;
  return r ? { ...toSummary(r), markdown: r.markdown } : null;
}

export function addVersion(docId: string, kind: VersionKind, title: string, label: string, markdown: string, at: string) {
  q.insert.run(docId, kind, title, label, markdown, at, at);
}

/** Records a text save: extends the latest text version if it belongs to the same typing session, otherwise adds one. */
export function recordTextSave(docId: string, title: string, markdown: string, at: string) {
  const latest = q.latest.get(docId) as VersionRow | undefined;
  if (latest && continuesTyping(latest, at)) q.extend.run(markdown, title, at, latest.id);
  else addVersion(docId, 'text', title, 'Edited text', markdown, at);
}

function continuesTyping(latest: VersionRow, at: string): boolean {
  const t = Date.parse(at);
  return latest.kind === 'text' && t - Date.parse(latest.ended_at) < VERSION_PAUSE_MS && t - Date.parse(latest.created_at) < VERSION_MAX_SPAN_MS;
}
