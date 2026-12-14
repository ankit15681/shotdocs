// Turns print HTML into a PDF file with one shared headless Chrome.
// Chrome loads the page from this server (/internal/print/:token), so fonts and images
// come over the same origin the page's CSP allows.
import crypto from 'node:crypto';
import fs from 'node:fs';
import puppeteer, { type Browser } from 'puppeteer';
import { HOST, PORT, RENDER_TIMEOUT_MS } from '../../constants.ts';
import { normalizePdf } from './pdf-normalize.ts';

/** Print pages waiting for Chrome to load them, by single-use token. */
const printPages = new Map<string, string>();

export function printPageHtml(token: string): string | undefined {
  return printPages.get(token);
}

/** Prints `html` and writes the normalized PDF to `file`. `onProgress` gets 0..1 for the steps inside. */
export async function renderPdf(html: string, title: string, hash: string, file: string, onProgress: (p: number) => void): Promise<void> {
  try {
    await printOnce(html, title, hash, file, onProgress);
  } catch (e) {
    if (!isBrowserCrash(e)) throw e;
    // A crashed browser is relaunched once before the export counts as failed.
    console.warn(`[export] renderer stopped (${(e as Error).message.slice(0, 80)}); retrying once`);
    await forgetDeadBrowser();
    await printOnce(html, title, hash, file, onProgress);
  }
}

async function printOnce(html: string, title: string, hash: string, file: string, onProgress: (p: number) => void) {
  const token = crypto.randomBytes(12).toString('hex');
  printPages.set(token, html);
  const page = await (await getBrowser()).newPage();
  const timer = setTimeout(() => page.close().catch(() => {}), RENDER_TIMEOUT_MS);
  try {
    await page.goto(`http://${HOST}:${PORT}/internal/print/${token}`, { waitUntil: 'load', timeout: RENDER_TIMEOUT_MS });
    // Every font and image must be ready, or Chrome may print before they appear.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    });
    onProgress(0.6);
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: footerHtml(title),
      tagged: true, // structure for screen readers
      outline: true, // bookmarks from headings
      timeout: RENDER_TIMEOUT_MS,
    });
    onProgress(0.85);
    writeAtomically(file, await normalizePdf(pdf, title, hash), token);
  } finally {
    clearTimeout(timer);
    printPages.delete(token);
    await page.close().catch(() => {});
  }
}

/** Page footer: the title on the left, "page / total" on the right. */
function footerHtml(title: string): string {
  const t = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<div style="width:100%;margin:0 20mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif;font-size:7.5pt;color:#8A857E">
    <span>${t}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
}

/** Write to a temp file and rename, so a reader never sees half a PDF. */
function writeAtomically(file: string, bytes: Uint8Array, tag: string) {
  const tmp = `${file}.${tag}.tmp`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, file);
}

function isBrowserCrash(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : '';
  return /Target closed|Session closed|disconnected|Protocol error|Navigating frame was detached/i.test(msg);
}

// ---- The shared browser --------------------------------------------------------

let browserPromise: Promise<Browser> | null = null;

function getBrowser(): Promise<Browser> {
  browserPromise ??= puppeteer
    .launch({ headless: true, args: ['--font-render-hinting=none', '--disable-dev-shm-usage', '--no-first-run', '--disable-extensions'] })
    .then((b) => {
      b.on('disconnected', () => (browserPromise = null));
      return b;
    })
    .catch((e) => {
      browserPromise = null;
      throw e;
    });
  return browserPromise;
}

/** Forget the browser only if it really died, so several failed renders share one relaunch. */
async function forgetDeadBrowser() {
  const p = browserPromise;
  const b = await p?.catch(() => null);
  if (p && !b?.connected && browserPromise === p) browserPromise = null;
}

export async function closeBrowser() {
  const p = browserPromise;
  browserPromise = null;
  await p?.then((b) => b.close()).catch(() => {});
}
