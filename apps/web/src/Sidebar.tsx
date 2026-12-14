// The left column: new document, import, search and the document list.
import { useId, useState } from 'react';
import type { DocSummary } from '@shotdocs/shared';
import { Icon } from './lib/icons.tsx';
import { plural, timeAgo } from './lib/format.ts';
import { Button, IconButton, Note, SectionLabel, cx } from './ui/index.ts';

type Props = {
  docs: DocSummary[] | null;
  activeId: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
  onImport: () => void;
  onDelete: (doc: DocSummary) => void;
};

export function Sidebar({ docs, activeId, onOpen, onCreate, onImport, onDelete }: Props) {
  const [query, setQuery] = useState('');
  const listHeading = useId();
  const shown = (docs ?? []).filter((d) => d.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          S
        </div>
        <div className="brand-name">ShotDocs</div>
        <div className="brand-sub">Local workspace</div>
      </div>

      <div className="side-actions">
        <Button variant="primary" icon="plus" onClick={onCreate}>
          New document
        </Button>
        <IconButton icon="import" label="Import markdown" onClick={onImport} />
      </div>

      <label className="search">
        <Icon name="search" size={15} />
        <span className="visually-hidden">Search documents</span>
        <input type="search" placeholder="Search documents" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      <nav className="doc-nav" aria-labelledby={listHeading}>
        <SectionLabel id={listHeading}>Documents</SectionLabel>
        <ul className="plain-list doc-list">
          {shown.map((d) => (
            <DocItem key={d.id} doc={d} active={d.id === activeId} onOpen={onOpen} onDelete={onDelete} />
          ))}
        </ul>
        {docs && !shown.length && <Note className="pad">No documents match.</Note>}
      </nav>

      <p className="side-foot">Markdown is saved on this machine. Drop a .md file with its images anywhere to import.</p>
    </aside>
  );
}

/** The link opens the document; the delete button sits beside it (a button may not be inside a link). */
function DocItem({ doc, active, onOpen, onDelete }: { doc: DocSummary; active: boolean; onOpen: (id: string) => void; onDelete: (doc: DocSummary) => void }) {
  return (
    <li className="doc-item">
      <a
        href={`/d/${doc.id}`}
        className={cx('doc-link', active && 'active')}
        aria-current={active ? 'page' : undefined}
        onClick={(e) => {
          e.preventDefault();
          onOpen(doc.id);
        }}
      >
        <span className="t">{doc.title}</span>
        <span className="m">
          Edited {timeAgo(doc.updatedAt)}
          {doc.images ? ` · ${plural(doc.images, 'image')}` : ''}
        </span>
      </a>
      <IconButton bare className="del" icon="trash" label={`Delete ${doc.title}`} onClick={() => onDelete(doc)} />
    </li>
  );
}
