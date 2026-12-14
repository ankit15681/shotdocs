// Importing a markdown file with the images it links to, and loading the sample documents on first start.
import fs from 'node:fs';
import path from 'node:path';
import { createDoc } from '../models/document.model.ts';
import { addImage } from './image-storage.service.ts';

export type ImportFile = { name: string; data: Buffer };

// Matches ![alt](url "title") and captures the url.
const IMG_RE = /(!\[[^\]]*\]\()\s*(<[^>]+>|[^)\s]+)((?:\s+"[^"]*")?\s*\))/g;

function normalise(ref: string): string {
  let r = ref.replace(/^<|>$/g, '');
  try {
    r = decodeURIComponent(r);
  } catch {}
  return r.replace(/^\.\//, '').replace(/\\/g, '/');
}

/** Image paths a markdown file refers to that would need uploading (not web or app URLs). */
function localImageRefs(markdown: string): string[] {
  const out = new Set<string>();
  for (const m of markdown.matchAll(IMG_RE)) {
    const ref = normalise(m[2]);
    if (!/^(https?:|data:|\/api\/)/i.test(ref)) out.add(ref);
  }
  return [...out];
}

/**
 * Create a document from a markdown file and the images it links to. Images are
 * matched by relative path first, then by file name; links rewritten to app URLs.
 */
export async function importMarkdown(markdown: string, files: ImportFile[], label = 'Imported'): Promise<{ docId: string; missing: string[] }> {
  const byPath = new Map(files.map((f) => [f.name.replace(/\\/g, '/').replace(/^\.\//, ''), f]));
  const byBase = new Map(files.map((f) => [path.basename(f.name), f]));
  const uploaded = new Map<string, string>();
  const missing: string[] = [];
  for (const ref of localImageRefs(markdown)) {
    const f = byPath.get(ref) ?? byBase.get(path.basename(ref));
    if (!f) {
      missing.push(ref);
      continue;
    }
    const img = await addImage(f.data, path.basename(f.name));
    uploaded.set(ref, img.src);
  }
  const rewritten = markdown.replace(IMG_RE, (whole, open: string, url: string, close: string) => {
    const src = uploaded.get(normalise(url));
    return src ? `${open}${src}${close}` : whole;
  });
  const doc = createDoc(rewritten.replace(/\r\n/g, '\n'), 'import', label);
  return { docId: doc.id, missing };
}

/** Load the sample documents that ship in /samples, once, on first start. */
export async function seedSamples(dir: string) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir).sort()) {
    const md = path.join(dir, name, 'document.md');
    if (!fs.existsSync(md)) continue;
    const imgDir = path.join(dir, name, 'images');
    const files = fs.existsSync(imgDir) ? fs.readdirSync(imgDir).map((f) => ({ name: `images/${f}`, data: fs.readFileSync(path.join(imgDir, f)) })) : [];
    await importMarkdown(fs.readFileSync(md, 'utf8'), files, 'Imported from samples');
  }
}
