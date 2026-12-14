// Import a markdown file with the images it links to. Shows which links found a file
// before anything is uploaded.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.ts';
import { errorMessage, plural } from '../lib/format.ts';
import { Button, Dialog, Note, Tag, cx } from '../ui/index.ts';
import { filesFromDrop, findFileForLink, isImage, isMarkdown, localImageLinks, type RelFile } from './dropped-files.ts';

export function ImportDialog({ initial, onClose, onImported }: { initial: RelFile[]; onClose: () => void; onImported: (docId: string) => void }) {
  const [files, setFiles] = useState<RelFile[]>(initial);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mdFile = files.find(isMarkdown);
  const images = files.filter(isImage);

  useEffect(() => {
    setMarkdown(null);
    mdFile?.text().then(setMarkdown);
  }, [mdFile]);

  /** One row per local image link, with the file it matched (if any). */
  const rows = useMemo(() => (markdown == null ? [] : localImageLinks(markdown).map((ref) => ({ ref, match: findFileForLink(ref, images) }))), [markdown, images]);
  const missing = rows.filter((r) => !r.match);

  /** Adds more files. A new markdown file replaces the old one. */
  const add = (list: RelFile[]) => {
    setFiles((prev) => [...(list.some(isMarkdown) ? prev.filter((f) => !isMarkdown(f)) : prev), ...list]);
  };

  const submit = async () => {
    if (!mdFile) return;
    setBusy(true);
    setError(null);
    try {
      const matched = rows.flatMap((r) => (r.match ? [{ ref: r.ref, file: r.match }] : []));
      const result = await api.importMarkdown(mdFile, matched);
      onImported(result.docId);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Import a markdown file"
      description="Add the .md file and the images it links to. Links like images/shot.png are matched by path, then by file name."
      onClose={onClose}
      footer={
        <>
          {missing.length > 0 && <Note className="push-left">{plural(missing.length, 'missing image link')} will be kept as is</Note>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!mdFile || busy} onClick={submit}>
            {busy ? 'Importing…' : missing.length ? 'Import anyway' : 'Import'}
          </Button>
        </>
      }
    >
      {/* A label around a visually hidden file input: clicking or pressing Space/Enter on it opens the picker. */}
      <label
        className={cx('dropzone', over && 'over')}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          setOver(false);
          add(await filesFromDrop(e.dataTransfer));
        }}
      >
        <strong>{mdFile ? mdFile.name : 'Drop a folder, or a .md file and images'}</strong>
        {mdFile ? `${plural(images.length, 'image')} added · drop more to add them` : 'or click to choose files'}
        <input type="file" multiple className="visually-hidden" accept=".md,.markdown,.txt,image/*" onChange={(e) => add([...(e.target.files ?? [])])} />
      </label>

      {rows.length > 0 && (
        <ul className="plain-list file-list" aria-label="Image links in the file">
          {rows.map((r) => (
            <li className="file-row" key={r.ref}>
              <span className="name" title={r.ref}>
                {r.ref}
              </span>
              {r.match ? <Tag tone="ok">Matched</Tag> : <Tag tone="warn">Missing — add it or skip</Tag>}
            </li>
          ))}
        </ul>
      )}
      {markdown != null && rows.length === 0 && <Note>This file has no local image links.</Note>}
      {error && <Note error>{error}</Note>}
    </Dialog>
  );
}
