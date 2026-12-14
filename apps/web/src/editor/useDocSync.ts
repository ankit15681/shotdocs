// Keeps the open document in sync with the server.
//
//   - Autosave 700 ms after typing stops. Every save sends `baseRev`, the revision it was
//     based on; if another tab saved first the server answers 409 and nothing is overwritten.
//   - Every unsaved change is also written to localStorage (drafts.ts) straight away.
//   - Offline: keeps retrying; the draft survives until the server has it.
//   - Another tab saved: reload quietly if there are no local edits, otherwise show a conflict.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { DocFull } from '@shotdocs/shared';
import { api, CLIENT_ID, HttpError } from '../lib/api.ts';
import { onServerEvent } from '../lib/server-events.ts';
import { clearDraft, readDraft, writeDraft } from './drafts.ts';

export type SaveStatus = 'loading' | 'saved' | 'saving' | 'offline' | 'conflict' | 'error';

const SAVE_DELAY = 700;
const RETRY_DELAY = 4000;

export function setMarkdown(editor: Editor, markdown: string) {
  editor.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false });
}

export function useDocSync(docId: string, editor: Editor | null) {
  const [status, setStatus] = useState<SaveStatus>('loading');
  const [doc, setDoc] = useState<DocFull | null>(null);
  /** The server's version while there is a conflict; null otherwise. */
  const [conflict, setConflict] = useState<DocFull | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** The server revision the editor content is based on. */
  const rev = useRef(0);
  /** What the server has, in the editor's own markdown serialisation. Equal to the editor's markdown = nothing to save. */
  const baseline = useRef('');
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef<Promise<void> | null>(null);
  const conflictRef = useRef<DocFull | null>(null);
  conflictRef.current = conflict;

  const editorMarkdown = useCallback(() => (editor && !editor.isDestroyed ? editor.getMarkdown() : baseline.current), [editor]);
  const hasUnsavedEdits = () => editorMarkdown() !== baseline.current;

  /** Puts a server version in the editor and makes it the new baseline. */
  const showServerVersion = useCallback(
    (d: DocFull) => {
      if (!editor) return;
      setMarkdown(editor, d.markdown);
      rev.current = d.rev;
      baseline.current = editor.getMarkdown();
      setDoc(d);
    },
    [editor],
  );

  const enterConflict = (theirs: DocFull) => {
    setConflict(theirs);
    setStatus('conflict');
  };

  // ---- Saving -----------------------------------------------------------------------------

  const save = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    if (!editor || conflictRef.current) return;
    // One save at a time: wait for the running one, then save whatever is newer.
    if (inflight.current) {
      await inflight.current;
      return save();
    }
    const markdown = editorMarkdown();
    if (markdown === baseline.current) {
      clearDraft(docId);
      setStatus('saved');
      return;
    }
    setStatus('saving');
    inflight.current = (async () => {
      try {
        const saved = await api.saveDoc(docId, markdown, rev.current);
        rev.current = saved.rev;
        baseline.current = markdown;
        setDoc((d) => (d ? { ...d, ...saved, markdown } : d));
        if (editorMarkdown() === markdown) {
          clearDraft(docId);
          setStatus('saved');
        } else {
          scheduleSave(); // typed more while saving
        }
      } catch (e) {
        if (e instanceof HttpError && e.status === 409) enterConflict(e.body.current);
        else if (e instanceof HttpError) setStatus('error');
        else {
          setStatus('offline');
          timer.current = window.setTimeout(() => void save(), RETRY_DELAY);
        }
      }
    })();
    await inflight.current;
    inflight.current = null;
  }, [docId, editor, editorMarkdown]);

  const scheduleSave = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), SAVE_DELAY);
  }, [save]);

  // ---- Loading: the server's version, then any draft left from last time ---------------------

  useEffect(() => {
    if (!editor) return;
    let alive = true;
    setStatus('loading');
    api
      .getDoc(docId)
      .then((d) => {
        if (!alive) return;
        showServerVersion(d);
        setStatus('saved');
        const draft = readDraft(docId);
        if (!draft || draft.markdown === baseline.current) return;
        setMarkdown(editor, draft.markdown);
        if (draft.baseRev === d.rev) {
          setNotice('Restored changes that had not reached the server yet.');
          scheduleSave();
        } else {
          enterConflict(d); // the server moved on since the draft was written: let the person choose
        }
      })
      .catch((e) => alive && setLoadError(e instanceof HttpError && e.status === 404 ? 'This document no longer exists.' : 'Could not load the document.'));
    return () => {
      alive = false;
    };
  }, [docId, editor, scheduleSave, showServerVersion]);

  // ---- Every edit: draft now, save after a pause -------------------------------------------------

  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => {
      if (status === 'loading' || !hasUnsavedEdits()) return;
      writeDraft(docId, editor.getMarkdown(), rev.current);
      if (conflictRef.current) return;
      setStatus((s) => (s === 'offline' ? s : 'saving'));
      scheduleSave();
    };
    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [editor, docId, scheduleSave, status]);

  // ---- Another tab saved this document --------------------------------------------------------------

  useEffect(() => {
    return onServerEvent((event, data) => {
      if (event !== 'doc-saved' || data.id !== docId || data.clientId === CLIENT_ID || data.rev <= rev.current) return;
      if (!editor || editor.isDestroyed) return;
      api.getDoc(docId).then((theirs) => {
        if (editor.isDestroyed || theirs.rev <= rev.current) return;
        // Checked after the fetch, so typing that happened while it loaded is never replaced.
        if (hasUnsavedEdits() || inflight.current) return enterConflict(theirs);
        const { from, to } = editor.state.selection;
        showServerVersion(theirs);
        const end = editor.state.doc.content.size;
        editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
        setNotice('Updated with changes from another tab.');
      });
    });
  }, [docId, editor, showServerVersion]);

  // ---- Leaving: back online, closing the tab, switching documents -------------------------------------

  useEffect(() => {
    const online = () => status === 'offline' && void save();
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedEdits()) return;
      void save();
      e.preventDefault();
    };
    window.addEventListener('online', online);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [status, save, editor]);

  useEffect(() => () => void save(), [save]);

  // ---- Resolving a conflict, and restores ------------------------------------------------------------

  /** Save this tab's text on top of the other version. */
  const keepMine = useCallback(async () => {
    const theirs = conflictRef.current;
    if (!theirs) return;
    rev.current = theirs.rev;
    baseline.current = theirs.markdown;
    conflictRef.current = null;
    setConflict(null);
    await save();
  }, [save]);

  /** Drop this tab's edits and load the other version. */
  const takeTheirs = useCallback(() => {
    const theirs = conflictRef.current;
    if (!theirs) return;
    showServerVersion(theirs);
    clearDraft(docId);
    setConflict(null);
    setStatus('saved');
  }, [docId, showServerVersion]);

  /** Show a document the server just produced (a restored version) without treating it as an edit. */
  const adopt = useCallback(
    (d: DocFull) => {
      showServerVersion(d);
      clearDraft(docId);
      setStatus('saved');
    },
    [docId, showServerVersion],
  );

  return { status, doc, rev, conflict, notice, setNotice, loadError, flush: save, keepMine, takeTheirs, adopt };
}
