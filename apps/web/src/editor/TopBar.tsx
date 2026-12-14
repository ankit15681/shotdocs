// The bar above the document: where you are, the save status, History and Export PDF.
import type { DocFull } from '@shotdocs/shared';
import { Banner, Button } from '../ui/index.ts';
import type { SaveStatus } from './useDocSync.ts';

const STATUS_TEXT: Record<SaveStatus, string> = {
  loading: 'Loading…',
  saved: 'Saved',
  saving: 'Saving…',
  offline: 'Offline — saved on this device',
  conflict: 'Not saved — changed elsewhere',
  error: 'Could not save',
};

type Props = {
  doc: DocFull | null;
  status: SaveStatus;
  showingHistory: boolean;
  exporting: boolean;
  onOpenHistory: () => void;
  onCloseHistory: () => void;
  onExport: () => void;
};

export function TopBar({ doc, status, showingHistory, exporting, onOpenHistory, onCloseHistory, onExport }: Props) {
  const title = doc?.title ?? '…';
  return (
    <header className="topbar">
      <nav className="crumbs" aria-label="Breadcrumb">
        <ol>
          <li>Documents</li>
          <li aria-current="page" title={title}>
            {title}
          </li>
        </ol>
      </nav>
      {!showingHistory && <SavePill status={status} />}
      <div className="top-actions">
        {showingHistory ? (
          <Button onClick={onCloseHistory}>Close history</Button>
        ) : (
          <Button icon="history" onClick={onOpenHistory} disabled={!doc}>
            History
          </Button>
        )}
        <Button variant="dark" icon="download" onClick={onExport} disabled={!doc || exporting}>
          Export PDF
        </Button>
      </div>
    </header>
  );
}

/** Announced politely to screen readers as it changes. */
function SavePill({ status }: { status: SaveStatus }) {
  return (
    <span className={`pill ${status === 'loading' ? 'saving' : status}`} role="status">
      <span className="dot" aria-hidden="true" />
      {STATUS_TEXT[status]}
    </span>
  );
}

/** Shown when another tab saved over the version this tab was editing. */
export function ConflictBanner({ onKeepMine, onTakeTheirs }: { onKeepMine: () => void; onTakeTheirs: () => void }) {
  return (
    <Banner
      tone="danger"
      title="This document changed in another tab."
      actions={
        <>
          <Button size="small" onClick={onTakeTheirs}>
            Load the other tab’s version
          </Button>
          <Button size="small" variant="primary" onClick={onKeepMine}>
            Keep mine
          </Button>
        </>
      }
    >
      Your edits here are kept on this device and have not been saved over the other version.
    </Banner>
  );
}
