// Checks the PDF export against the assignment's rules, using the running app.
//   npm start            (in one terminal)
//   npm run verify       (in another)
//
// For every document it checks: the same document always produces the same bytes,
// 12 exports started at once all finish, every screenshot is drawn once, whole,
// inside the page and at full resolution, no heading is the last thing on a page,
// and the text can be extracted (it is real text, not an image).

import crypto from 'node:crypto';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.SHOTDOCS_URL ?? 'http://localhost:5174';
const MM = 72 / 25.4;
const PAGE_H = 297 * MM;
const MARGIN_TOP = 18 * MM;
const MARGIN_BOTTOM = 20 * MM;

type Job = { id: string; status: string; hash: string; error?: string; pages?: number };
type Doc = { id: string; title: string; markdown: string };

let failures = 0;
function check(ok: boolean, msg: string) {
  console.log(`  ${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failures++;
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(BASE + path, init);
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

async function startExport(docId: string, force: boolean): Promise<Job> {
  return json<Job>(`/api/docs/${docId}/exports`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force }) });
}

async function waitAll(ids: string[], timeoutMs = 300_000): Promise<Map<string, Job>> {
  const t0 = Date.now();
  for (;;) {
    const jobs = await json<Job[]>('/api/exports');
    const mine = new Map(jobs.filter((j) => ids.includes(j.id)).map((j) => [j.id, j]));
    if ([...mine.values()].every((j) => j.status === 'ready' || j.status === 'failed') && mine.size === ids.length) return mine;
    if (Date.now() - t0 > timeoutMs) throw new Error('exports timed out');
    await new Promise((r) => setTimeout(r, 400));
  }
}

async function download(id: string): Promise<Uint8Array> {
  const r = await fetch(`${BASE}/api/exports/${id}/download`);
  if (!r.ok) throw new Error(`download ${id}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

const sha = (b: Uint8Array) => crypto.createHash('sha256').update(b).digest('hex');

function norm(s: string): string {
  return s.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
}

type Img = { page: number; w: number; h: number; x0: number; y0: number; x1: number; y1: number };
type Line = { page: number; y: number; text: string };

async function analyse(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), useSystemFonts: false }).promise;
  const images: Img[] = [];
  const lines: Line[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const ops = await page.getOperatorList();
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack: number[][] = [];
    const mul = (m: number[], n: number[]) => [
      m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
    ];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.transform) ctm = mul(ctm, args);
      else if (fn === OPS.paintImageXObject) {
        const [, w, h] = args;
        const xs = [ctm[4], ctm[4] + ctm[0], ctm[4] + ctm[2], ctm[4] + ctm[0] + ctm[2]];
        const ys = [ctm[5], ctm[5] + ctm[1], ctm[5] + ctm[3], ctm[5] + ctm[1] + ctm[3]];
        images.push({ page: p, w, h, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
      }
    }
    const tc = await page.getTextContent();
    const byY = new Map<number, string[]>();
    for (const it of tc.items as { str: string; transform: number[] }[]) {
      if (!it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      byY.set(y, [...(byY.get(y) ?? []), it.str]);
    }
    for (const [y, parts] of byY) lines.push({ page: p, y, text: norm(parts.join(' ')) });
  }
  return { pages: pdf.numPages, images, lines };
}

async function expectedImages(markdown: string) {
  const refs = [...markdown.matchAll(/\/api\/images\/([\w-]+)\/r\/(\d+)/g)];
  const out: { w: number; h: number }[] = [];
  for (const m of refs) {
    const meta = await json<any>(`/api/images/${m[1]}/r/${m[2]}/meta`);
    const crop = meta.edits.crop ?? { w: meta.image.width, h: meta.image.height };
    out.push({ w: crop.w, h: crop.h });
  }
  return out;
}

async function main() {
  const docs: Doc[] = [];
  for (const d of await json<{ id: string }[]>('/api/docs')) docs.push(await json<Doc>(`/api/docs/${d.id}`));
  console.log(`Checking ${docs.length} documents at ${BASE}\n`);
  const reference = new Map<string, string>();

  for (const doc of docs) {
    console.log(`${doc.title}`);
    const a = await startExport(doc.id, true);
    const ja = (await waitAll([a.id])).get(a.id)!;
    check(ja.status === 'ready', `export finished${ja.error ? ` (${ja.error})` : ''}`);
    const bytesA = await download(a.id);
    const b = await startExport(doc.id, true);
    await waitAll([b.id]);
    const bytesB = await download(b.id);
    check(sha(bytesA) === sha(bytesB), `rendering twice gives identical bytes (${sha(bytesA).slice(0, 12)}…, ${(bytesA.length / 1024).toFixed(0)} KB)`);
    reference.set(doc.id, sha(bytesA));

    const { pages, images, lines } = await analyse(bytesA);
    const expected = await expectedImages(doc.markdown);
    check(images.length === expected.length, `${pages} pages, ${images.length} of ${expected.length} screenshots drawn, each exactly once`);
    images.forEach((img, i) => {
      const exp = expected[i];
      const inside = img.y0 >= MARGIN_BOTTOM - 1 && img.y1 <= PAGE_H - MARGIN_TOP + 1;
      check(inside, `screenshot ${i + 1} is whole on page ${img.page} (${(img.y1 - img.y0) / MM | 0} mm tall, inside the margins)`);
      if (exp) check(img.w >= exp.w && img.h >= exp.h, `screenshot ${i + 1} embedded at full resolution (${img.w}×${img.h}, source ${exp.w}×${exp.h})`);
    });

    const headings = doc.markdown.split('\n').filter((l) => /^#{1,6}\s/.test(l)).map((l) => norm(l.replace(/^#+\s+/, '').replace(/&amp;/g, '&')));
    for (const h of headings) {
      const key = h.slice(0, 24);
      const line = lines.find((l) => l.text.startsWith(key));
      if (!line) {
        check(false, `heading found as text: "${h}"`);
        continue;
      }
      const below =
        lines.some((l) => l.page === line.page && l.y < line.y - 4 && l.y > MARGIN_BOTTOM - 2) ||
        images.some((i) => i.page === line.page && i.y1 < line.y);
      check(below, `heading "${h.slice(0, 48)}" has content after it on page ${line.page}`);
    }
    check(lines.some((l) => l.text.length > 40), 'text is selectable (extracted from the PDF)');
    console.log('');
  }

  console.log('12 exports started at the same moment');
  const t0 = Date.now();
  const started = await Promise.all(Array.from({ length: 12 }, (_, i) => startExport(docs[i % docs.length].id, true)));
  const done = await waitAll(started.map((s) => s.id));
  const ok = [...done.values()].filter((j) => j.status === 'ready').length;
  check(ok === 12, `${ok}/12 finished in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  let same = 0;
  for (const [i, s] of started.entries()) if (sha(await download(s.id)) === reference.get(docs[i % docs.length].id)) same++;
  check(same === 12, `${same}/12 match the single-export bytes`);

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
