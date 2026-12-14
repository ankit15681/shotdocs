// Files from a drag-and-drop or a file picker, keeping folder-relative paths, and matching
// a markdown file's image links to them.

/** A file with its path relative to the dropped folder that holds the markdown, e.g. "images/a.png". */
export type RelFile = File & { relPath?: string };

const MARKDOWN_RE = /\.(md|markdown|txt)$/i;
const IMAGE_RE = /\.(png|jpe?g|webp|gif)$/i;

export const isMarkdown = (f: File) => MARKDOWN_RE.test(f.name);
export const isImage = (f: File) => f.type.startsWith('image/') || IMAGE_RE.test(f.name);

const pathOf = (f: RelFile) => f.relPath || f.webkitRelativePath || f.name;
const baseName = (p: string) => p.split('/').pop() ?? p;

/** Reads the files out of a drop, walking into folders so "images/x.png" keeps its path. */
export async function filesFromDrop(dt: DataTransfer): Promise<RelFile[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  if (!entries.length) return [...dt.files];

  const out: RelFile[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      out.push(Object.assign(file, { relPath: prefix + file.name }));
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      let batch: FileSystemEntry[];
      do {
        batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        for (const e of batch) await walk(e, `${prefix}${entry.name}/`);
      } while (batch.length);
    }
  };
  for (const e of entries) await walk(e, '');

  // Make paths relative to the folder that holds the markdown file.
  const md = out.find(isMarkdown);
  const root = md?.relPath?.includes('/') ? md.relPath.slice(0, md.relPath.lastIndexOf('/') + 1) : '';
  if (root) for (const f of out) if (f.relPath?.startsWith(root)) f.relPath = f.relPath.slice(root.length);
  return out;
}

const IMAGE_LINK_RE = /!\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)/g;

/** The image links in a markdown file that point at local files (not web or app URLs). */
export function localImageLinks(markdown: string): string[] {
  const out = new Set<string>();
  for (const m of markdown.matchAll(IMAGE_LINK_RE)) {
    let ref = m[1].replace(/^<|>$/g, '');
    try {
      ref = decodeURIComponent(ref);
    } catch {
      // keep it as written
    }
    ref = ref.replace(/^\.\//, '');
    if (!/^(https?:|data:|\/api\/)/i.test(ref)) out.add(ref);
  }
  return [...out];
}

/** Finds the file for a link: same relative path first, then the same file name. */
export function findFileForLink(link: string, images: RelFile[]): RelFile | undefined {
  return images.find((f) => pathOf(f) === link) ?? images.find((f) => baseName(pathOf(f)) === baseName(link));
}
