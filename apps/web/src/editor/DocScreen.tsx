// One open document: the top bar, the editor (or its history), and the screenshot editor.
import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { parseImageSrc } from '@shotdocs/shared';
import { api } from '../lib/api.ts';
import { errorMessage } from '../lib/format.ts';
import { buildExtensions, type EditImageRequest } from './extensions.ts';
import { useDocSync } from './useDocSync.ts';
import { imagePasteAndDrop, replaceImageSrc, uploadAndInsert } from './images.ts';
import { ConflictBanner, TopBar } from './TopBar.tsx';
import { SelectionBubble, TableBubble } from './Menus.tsx';
import { SlashMenu } from './SlashMenu.tsx';
import { ShotEditor } from '../shots/ShotEditor.tsx';
import { HistoryView } from '../history/HistoryView.tsx';
import { EmptyState } from '../ui/index.ts';

const NEW_DOC_MARKDOWN = '# Untitled';

export function DocScreen({ docId, onToast }: { docId: string; onToast: (msg: string) => void }) {
  const [mode, setMode] = useState<'edit' | 'history'>('edit');
  const [editingImage, setEditingImage] = useState<EditImageRequest | null>(null);
  const [exporting, setExporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const editor = useDocumentEditor(docId, setEditingImage);
  const sync = useDocSync(docId, editor);

  useEffect(() => {
    if (sync.doc) document.title = `${sync.doc.title} · ShotDocs`;
  }, [sync.doc?.title]);

  useEffect(() => {
    if (!sync.notice) return;
    onToast(sync.notice);
    sync.setNotice(null);
  }, [sync.notice]);

  useSelectTitleOfNewDoc(editor, sync.doc?.markdown);

  const exportPdf = async () => {
    if (!editor) return;
    setExporting(true);
    try {
      void sync.flush();
      // Sends the editor's current markdown, so the PDF matches the screen even before the save lands.
      await api.exportPdf(docId, editor.getMarkdown());
    } catch (e) {
      onToast(`Export could not start: ${errorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  };

  const openHistory = async () => {
    await sync.flush();
    setMode('history');
  };

  const onImageSaved = (req: EditImageRequest, newSrc: string) => {
    setEditingImage(null);
    if (editor && !replaceImageSrc(editor, req.src, req.getPos(), newSrc)) {
      onToast('The image was removed from the document, so the edit was not applied.');
    }
  };

  if (sync.loadError) return <EmptyState>{sync.loadError}</EmptyState>;

  const imageBeingEdited = editingImage ? parseImageSrc(editingImage.src) : null;

  return (
    <>
      <TopBar
        doc={sync.doc}
        status={sync.status}
        showingHistory={mode === 'history'}
        exporting={exporting}
        onOpenHistory={openHistory}
        onCloseHistory={() => setMode('edit')}
        onExport={exportPdf}
      />

      {mode === 'edit' && sync.conflict && <ConflictBanner onKeepMine={sync.keepMine} onTakeTheirs={sync.takeTheirs} />}

      {/* Hidden, not unmounted, during history, so the editor keeps its undo stack. */}
      <div className="scroller" style={{ display: mode === 'edit' ? undefined : 'none' }}>
        <div className="page">
          {editor && (
            <>
              <EditorContent editor={editor} />
              <SelectionBubble editor={editor} />
              <TableBubble editor={editor} />
              <SlashMenu editor={editor} pickImage={() => fileInput.current?.click()} />
            </>
          )}
        </div>
      </div>

      {mode === 'history' && sync.doc && (
        <HistoryView
          docId={docId}
          currentRev={sync.rev.current}
          onClose={() => setMode('edit')}
          onRestored={(d) => {
            sync.adopt(d);
            setMode('edit');
            onToast('Version restored. The previous state is still in history.');
          }}
          onConflict={() => onToast('The document changed in another tab. Reload and try again.')}
        />
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (editor) void uploadAndInsert(editor, files);
        }}
      />

      {editingImage && imageBeingEdited && (
        <ShotEditor imageId={imageBeingEdited.id} rev={imageBeingEdited.rev} onClose={() => setEditingImage(null)} onSaved={(src) => onImageSaved(editingImage, src)} />
      )}
    </>
  );
}

/** The Tiptap editor for one document, with image paste/drop and the "Edit image" hook wired in. */
function useDocumentEditor(docId: string, onEditImage: (req: EditImageRequest) => void): Editor | null {
  // Tiptap keeps the options it was created with, so callbacks go through refs to stay current.
  const onEditRef = useRef(onEditImage);
  onEditRef.current = onEditImage;
  const editorRef = useRef<Editor | null>(null);

  const extensions = useMemo(() => buildExtensions({ onEditImage: (r) => onEditRef.current(r), placeholder: true }), []);
  const editor = useEditor(
    {
      extensions,
      immediatelyRender: true,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: { class: 'prose', spellcheck: 'true', 'aria-label': 'Document' },
        ...imagePasteAndDrop(() => editorRef.current),
      },
    },
    [docId],
  );
  editorRef.current = editor;
  return editor;
}

/** In a brand-new document, select the placeholder title so typing replaces it. */
function useSelectTitleOfNewDoc(editor: Editor | null, markdown: string | undefined) {
  const done = useRef(false);
  useEffect(() => {
    if (!editor || markdown == null || done.current) return;
    done.current = true;
    if (markdown.trim() !== NEW_DOC_MARKDOWN) return;
    const title = editor.state.doc.firstChild;
    editor.chain().focus().setTextSelection({ from: 1, to: 1 + (title?.content.size ?? 0) }).run();
  }, [editor, markdown]);
}
