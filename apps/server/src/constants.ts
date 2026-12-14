// Settings and fixed limits for the whole server. Values marked "env" can be set in
// apps/server/.env (see .env.example); everything else is a constant of the app.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---- Paths ---------------------------------------------------------------------------

/** The repository root. */
const ROOT = path.resolve(here, '../../..');
/** env SHOTDOCS_DATA_DIR: where the database, images, cache and PDFs live. */
export const DATA_DIR = path.resolve(process.env.SHOTDOCS_DATA_DIR ?? path.join(ROOT, 'data'));
export const DB_FILE = path.join(DATA_DIR, 'shotdocs.db');
export const ORIGINALS_DIR = path.join(DATA_DIR, 'images');
export const CACHE_DIR = path.join(DATA_DIR, 'cache');
export const EXPORT_DIR = path.join(DATA_DIR, 'exports');
/** The built web app, served as static files. */
export const WEB_DIST = path.join(ROOT, 'apps/web/dist');
export const FONTS_DIR = path.join(ROOT, 'node_modules/geist/dist/fonts');
export const SAMPLES_DIR = path.join(ROOT, 'samples');

// ---- Server ----------------------------------------------------------------------------

/** env PORT */
export const PORT = Number(process.env.PORT ?? 5174);
/** env HOST. Local only by default. */
export const HOST = process.env.HOST ?? '127.0.0.1';
export const JSON_BODY_LIMIT = '10mb';

// ---- Images ----------------------------------------------------------------------------

export const MAX_IMAGE_BYTES = 40 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 12000 * 12000;
export const MAX_UPLOAD_FILES = 60;
/** Widths the document view may ask for. A short fixed list keeps the cache bounded. */
export const SCREEN_WIDTHS = [1000, 1600, 2400];

// ---- Version history ----------------------------------------------------------------------

/** Text saves within this pause extend the latest version instead of adding one. */
export const VERSION_PAUSE_MS = 90_000;
/** One version never spans more than this, even during non-stop typing. */
export const VERSION_MAX_SPAN_MS = 10 * 60_000;

// ---- PDF export ---------------------------------------------------------------------------

/** env EXPORT_CONCURRENCY: how many PDFs render at once in the shared browser. */
export const EXPORT_CONCURRENCY = Number(process.env.EXPORT_CONCURRENCY ?? 3);
/** Bump when the PDF output changes, so cached PDFs are not reused. */
export const RENDERER_VERSION = '3';
export const RENDER_TIMEOUT_MS = 120_000;
/** Finished export jobs kept in memory (their PDFs stay on disk). */
export const MAX_JOBS_KEPT = 100;
