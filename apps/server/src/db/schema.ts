// The database schema. Created on first start; every statement is safe to run again.
export const SCHEMA = `

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    markdown TEXT NOT NULL,
    rev INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  -- Each row is a snapshot. Consecutive text saves extend the latest snapshot
  -- (ended_at moves forward) instead of adding a row per keystroke.
  CREATE TABLE IF NOT EXISTS versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    markdown TEXT NOT NULL,
    created_at TEXT NOT NULL,
    ended_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS versions_doc ON versions(doc_id, id);

  -- Originals are stored once, by content hash, and never modified.
  CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    ext TEXT NOT NULL,
    mime TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  -- Every save in the screenshot editor adds an immutable revision.
  CREATE TABLE IF NOT EXISTS image_revisions (
    image_id TEXT NOT NULL REFERENCES images(id) ON DELETE CASCADE,
    rev INTEGER NOT NULL,
    edits TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (image_id, rev)
  );
`;
