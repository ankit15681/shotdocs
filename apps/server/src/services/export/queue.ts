// The export job queue. A request returns a job at once; the PDF is made in the
// background, at most EXPORT_CONCURRENCY at a time, and progress goes out as SSE events.
//
// A job's PDF is identified by a hash of its content, so:
//   - a PDF that already exists for that content is returned immediately (cached), and
//   - jobs with the same content that run together share one render.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import type { ExportJob } from '@shotdocs/shared';
import { EXPORT_CONCURRENCY, EXPORT_DIR, MAX_JOBS_KEPT, RENDERER_VERSION } from '../../constants.ts';
import { broadcast } from '../events.service.ts';
import { renderPrintHtml } from './print-html.ts';
import { closeBrowser, renderPdf } from './pdf-renderer.ts';

fs.mkdirSync(EXPORT_DIR, { recursive: true });

type Job = ExportJob & { markdown: string };

const jobs = new Map<string, Job>();
const waiting: Job[] = [];
let running = 0;
/** Renders in progress, by content hash. */
const renders = new Map<string, Promise<void>>();

export function pdfPath(hash: string): string {
  return path.join(EXPORT_DIR, `${hash}.pdf`);
}

export function listJobs(): ExportJob[] {
  return [...jobs.values()].reverse().map(toPublic);
}

export function getJob(id: string): ExportJob | null {
  const job = jobs.get(id);
  return job ? toPublic(job) : null;
}

/**
 * Queue an export of this exact markdown. The markdown pins immutable image revisions,
 * so it fully determines the PDF.
 */
export function enqueueExport(docId: string, title: string, markdown: string, force = false): ExportJob {
  const job: Job = {
    id: `exp_${crypto.randomBytes(6).toString('hex')}`,
    docId,
    title,
    status: 'queued',
    progress: 0,
    hash: contentHash(title, markdown),
    cached: false,
    createdAt: new Date().toISOString(),
    markdown,
  };
  jobs.set(job.id, job);
  forgetOldJobs();

  const file = pdfPath(job.hash);
  if (!force && fs.existsSync(file)) {
    update(job, { status: 'ready', progress: 1, cached: true, finishedAt: new Date().toISOString(), bytes: fs.statSync(file).size });
  } else {
    update(job, {});
    waiting.push(job);
    startWaitingJobs();
  }
  return toPublic(job);
}

export function retryExport(id: string): ExportJob | null {
  const job = jobs.get(id);
  if (!job) return null;
  if (job.status === 'failed') {
    update(job, { status: 'queued', progress: 0, error: undefined });
    waiting.push(job);
    startWaitingJobs();
  }
  return toPublic(job);
}

export async function shutdownExports() {
  await closeBrowser();
}

// ---- Running jobs -----------------------------------------------------------------

function startWaitingJobs() {
  while (running < EXPORT_CONCURRENCY && waiting.length) {
    const job = waiting.shift()!;
    running++;
    run(job).finally(() => {
      running--;
      startWaitingJobs();
    });
  }
}

async function run(job: Job) {
  update(job, { status: 'rendering', progress: 0.05 });
  try {
    await sharedRender(job);
    const file = pdfPath(job.hash);
    const pages = (await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false })).getPageCount();
    update(job, { status: 'ready', progress: 1, finishedAt: new Date().toISOString(), bytes: fs.statSync(file).size, pages });
  } catch (e) {
    console.error(`[export] ${job.id} failed:`, e);
    update(job, { status: 'failed', progress: 0, error: friendlyError(e), finishedAt: new Date().toISOString() });
  }
}

/** Joins a render of the same content if one is running, otherwise starts it. */
function sharedRender(job: Job): Promise<void> {
  let render = renders.get(job.hash);
  if (!render) {
    render = (async () => {
      const html = await renderPrintHtml(job.markdown, job.title);
      update(job, { progress: 0.35 });
      await renderPdf(html, job.title, job.hash, pdfPath(job.hash), (progress) => update(job, { progress }));
    })().finally(() => renders.delete(job.hash));
    renders.set(job.hash, render);
  }
  return render;
}

// ---- Helpers --------------------------------------------------------------------

/** Same renderer version, title and markdown → same hash → same PDF. */
function contentHash(title: string, markdown: string): string {
  return crypto.createHash('sha256').update(`${RENDERER_VERSION}\n${title}\n${markdown}`).digest('hex').slice(0, 32);
}

/** Apply a change and tell every open tab. */
function update(job: Job, patch: Partial<ExportJob>) {
  Object.assign(job, patch);
  broadcast('export', toPublic(job));
}

/** The job without its markdown, which clients don't need. */
function toPublic(job: Job): ExportJob {
  const { markdown: _markdown, ...rest } = job;
  return rest;
}

function forgetOldJobs() {
  while (jobs.size > MAX_JOBS_KEPT) {
    const oldestDone = [...jobs.values()].find((j) => j.status === 'ready' || j.status === 'failed');
    if (!oldestDone) break;
    jobs.delete(oldestDone.id);
  }
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/timeout/i.test(msg)) return 'Rendering took too long';
  if (/Target closed|Session closed|browser has disconnected|Protocol error/i.test(msg)) return 'The PDF renderer stopped unexpectedly';
  return msg.slice(0, 200);
}
