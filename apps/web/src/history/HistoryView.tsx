import { useEffect, useId, useMemo, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { DocFull, VersionSummary } from '@shotdocs/shared';
import { api, HttpError } from '../lib/api.ts';
import { buildExtensions } from '../editor/extensions.ts';
import { Banner, Button, EmptyState, IconButton, Note, Tag, cx, type TagTone } from '../ui/index.ts';

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

const KIND: Record<string, { tag: string; tone: TagTone }> = {
  text: { tag: 'Text', tone: 'text' },
  image: { tag: 'Image', tone: 'image' },
  restore: { tag: 'Restore', tone: 'restore' },
  import: { tag: 'Import', tone: 'ok' },
  create: { tag: 'Created', tone: 'ok' },
};

function describe(v: VersionSummary): string {
  if (v.kind === 'restore') return `Restored the version from ${dayLabel(v.label.replace('Restored version from ', '')).toLowerCase()}, ${timeLabel(v.label.replace('Restored version from ', ''))}`;
  if (v.kind === 'text' && v.endedAt !== v.createdAt) return `Edited text from ${timeLabel(v.createdAt)}`;
  return v.label;
}

function Preview({ markdown }: { markdown: string }) {
  const extensions = useMemo(() => buildExtensions(), []);
  const editor = useEditor({ extensions, editable: false, content: markdown, contentType: 'markdown', immediatelyRender: true }, [markdown]);
  return <EditorContent editor={editor} />;
}

export function HistoryView({
  docId,
  currentRev,
  onClose,
  onRestored,
  onConflict,
}: {
  docId: string;
  currentRev: number;
  onClose: () => void;
  onRestored: (d: DocFull) => void;
  onConflict: () => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingId = useId();

  useEffect(() => {
    api.versions(docId).then((v) => {
      setVersions(v);
      setSelected(v[0]?.id ?? null);
    });
  }, [docId]);

  useEffect(() => {
    if (selected == null) return;
    setMarkdown(null);
    api.version(docId, selected).then((v) => setMarkdown(v.markdown));
  }, [docId, selected]);

  const latestId = versions?.[0]?.id;
  const sel = versions?.find((v) => v.id === selected);
  const groups = useMemo(() => {
    const out: { day: string; items: VersionSummary[] }[] = [];
    for (const v of versions ?? []) {
      const day = dayLabel(v.endedAt);
      if (out.at(-1)?.day !== day) out.push({ day, items: [] });
      out.at(-1)!.items.push(v);
    }
    return out;
  }, [versions]);

  const restore = async () => {
    if (selected == null) return;
    setBusy(true);
    try {
      onRestored(await api.restore(docId, selected, currentRev));
    } catch (e) {
      if (e instanceof HttpError && e.status === 409) onConflict();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="history">
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {sel && (
          <Banner
            tone="cream"
            title={sel.id === latestId ? 'Current version' : `Viewing ${dayLabel(sel.endedAt)}, ${timeLabel(sel.endedAt)}`}
            actions={
              <>
                <Button size="small" onClick={onClose}>
                  Back to current
                </Button>
                <Button size="small" variant="primary" onClick={restore} disabled={busy || sel.id === latestId}>
                  Restore this version
                </Button>
              </>
            }
          >
            {sel.id === latestId ? 'This is what the document looks like now.' : 'Read-only preview. Restoring keeps the current version in history.'}
          </Banner>
        )}
        <div className="scroller">
          <div className="page">{markdown == null ? <EmptyState>Loading version…</EmptyState> : <Preview markdown={markdown} />}</div>
        </div>
      </div>

      <aside className="history-panel" aria-labelledby={headingId}>
        <div className="history-head">
          <h2 id={headingId}>Version history</h2>
          <IconButton bare icon="close" label="Close history" onClick={onClose} />
        </div>
        <div className="history-list">
          {versions == null && <Note className="pad">Loading…</Note>}
          {groups.map((g) => (
            <DayGroup key={g.day} day={g.day} versions={g.items} latestId={latestId} selected={selected} onSelect={setSelected} />
          ))}
        </div>
        <p className="history-note">
          A version is saved after each pause in editing, after every image edit, and whenever a version is restored. Image edits are versions
          too, because the document points at a fixed revision of each screenshot.
        </p>
      </aside>
    </div>
  );
}

/** One day's versions: a heading and the list under it. */
function DayGroup({ day, versions, latestId, selected, onSelect }: { day: string; versions: VersionSummary[]; latestId?: number; selected: number | null; onSelect: (id: number) => void }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="history-day">
        {day}
      </h3>
      <ul className="plain-list">
        {versions.map((v) => (
          <li key={v.id}>
            <button type="button" className={cx('version', v.id === selected && 'on')} aria-current={v.id === selected ? 'true' : undefined} onClick={() => onSelect(v.id)}>
              <span className="when">
                {timeLabel(v.endedAt)}
                {v.id === latestId && <Tag tone="ok">Current</Tag>}
                <Tag tone={KIND[v.kind]?.tone ?? 'text'}>{KIND[v.kind]?.tag ?? v.kind}</Tag>
              </span>
              <span className="what">{describe(v)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
