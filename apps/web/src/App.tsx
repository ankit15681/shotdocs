// The app shell: sidebar, the open document, the exports panel, the import dialog and toasts.
// The open document is in the URL (/d/:id), so links and the back button work.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocSummary } from '@shotdocs/shared';
import { api } from './lib/api.ts';
import { onServerEvent } from './lib/server-events.ts';
import { Sidebar } from './Sidebar.tsx';
import { DocScreen } from './editor/DocScreen.tsx';
import { ExportsPanel } from './exports/ExportsPanel.tsx';
import { ImportDialog } from './import/ImportDialog.tsx';
import { useMarkdownDrop } from './import/useMarkdownDrop.ts';
import { EmptyState } from './ui/index.ts';

export function App() {
  const { docs, refresh } = useDocList();
  const [activeId, open] = useActiveDoc(docs);
  const [importFiles, setImportFiles] = useState<File[] | null>(null);
  const [toast, showToast] = useToast();
  const dragging = useMarkdownDrop(setImportFiles);

  const createDoc = async () => {
    const d = await api.createDoc('# Untitled\n\n');
    await refresh();
    open(d.id);
  };

  const deleteDoc = async (d: DocSummary) => {
    if (!confirm(`Delete “${d.title}”? Its history is deleted too.`)) return;
    await api.deleteDoc(d.id);
    await refresh();
  };

  const onImported = async (id: string) => {
    setImportFiles(null);
    await refresh();
    open(id);
    showToast('Imported.');
  };

  return (
    <div className={`app ${dragging ? 'dragging-file' : ''}`}>
      <Sidebar docs={docs} activeId={activeId} onOpen={open} onCreate={createDoc} onImport={() => setImportFiles([])} onDelete={deleteDoc} />

      <main className="main">
        {activeId ? (
          <DocScreen key={activeId} docId={activeId} onToast={showToast} />
        ) : (
          docs && <EmptyState>No documents yet. Create one or import a markdown file.</EmptyState>
        )}
      </main>

      <ExportsPanel />
      {importFiles && <ImportDialog initial={importFiles} onClose={() => setImportFiles(null)} onImported={onImported} />}
      {/* The live region stays mounted so screen readers announce each new message. */}
      <div role="status" aria-live="polite">
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}

/** The document list, refreshed whenever any tab creates, deletes, imports or saves a document. */
function useDocList() {
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const refresh = useCallback(() => api.listDocs().then(setDocs), []);
  useEffect(() => {
    void refresh();
    return onServerEvent((event) => {
      if (event === 'docs' || event === 'doc-saved') void refresh();
    });
  }, [refresh]);
  return { docs, refresh };
}

const docIdFromUrl = () => /^\/d\/([\w-]+)/.exec(location.pathname)?.[1] ?? null;

/** The open document, kept in the URL. Falls back to the first document when none (or a deleted one) is open. */
function useActiveDoc(docs: DocSummary[] | null): [string | null, (id: string | null) => void] {
  const [activeId, setActiveId] = useState<string | null>(docIdFromUrl());

  const open = useCallback((id: string | null, replace = false) => {
    setActiveId(id);
    const url = id ? `/d/${id}` : '/';
    if (location.pathname !== url) history[replace ? 'replaceState' : 'pushState'](null, '', url);
  }, []);

  useEffect(() => {
    const onBack = () => setActiveId(docIdFromUrl());
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  useEffect(() => {
    if (docs && !docs.some((d) => d.id === activeId)) open(docs[0]?.id ?? null, true);
  }, [docs, activeId, open]);

  return [activeId, open];
}

/** A short message at the bottom of the screen that disappears after a few seconds. */
function useToast(): [string | null, (msg: string) => void] {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);
  return [toast, show];
}
