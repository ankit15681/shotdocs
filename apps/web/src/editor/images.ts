// Putting images into the document (paste, drop, upload button), and swapping one for a
// newer revision after the screenshot editor saves.
import type { Editor } from '@tiptap/core';
import type { EditorView } from '@tiptap/pm/view';
import { api } from '../lib/api.ts';
import { errorMessage } from '../lib/format.ts';

const imageFiles = (files: Iterable<File> | ArrayLike<File> | null | undefined) => Array.from(files ?? []).filter((f) => f.type.startsWith('image/'));

/** "checkout-page.png" → "checkout page". Pasted screenshots have no useful name. */
function altText(file: File): string {
  if (!file.name || /^image\.\w+$/.test(file.name)) return 'Screenshot';
  return file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ');
}

/** Uploads each image and inserts it, at `pos` if given (a drop), otherwise at the cursor. */
export async function uploadAndInsert(editor: Editor, files: File[], pos?: number) {
  for (const file of imageFiles(files)) {
    try {
      const img = await api.uploadImage(file);
      const node = { type: 'image', attrs: { src: img.src, alt: altText(file) } };
      if (pos != null && pos <= editor.state.doc.content.size) {
        editor.chain().focus().insertContentAt(pos, node).run();
        pos = undefined; // the rest follow at the cursor
      } else {
        editor.chain().focus().insertContent(node).run();
      }
    } catch (e) {
      alert(`Could not add ${file.name || 'the image'}: ${errorMessage(e)}`);
    }
  }
}

/** Editor props that upload pasted and dropped images. Other pastes and drops are left to the editor. */
export function imagePasteAndDrop(getEditor: () => Editor | null) {
  return {
    handlePaste: (_view: EditorView, event: ClipboardEvent) => {
      const files = imageFiles(event.clipboardData?.files);
      if (!files.length) return false;
      event.preventDefault();
      void uploadAndInsert(getEditor()!, files);
      return true;
    },
    handleDrop: (view: EditorView, event: DragEvent, _slice: unknown, moved: boolean) => {
      const files = imageFiles(event.dataTransfer?.files);
      if (moved || !files.length) return false;
      event.preventDefault();
      const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
      void uploadAndInsert(getEditor()!, files, at?.pos);
      return true;
    },
  };
}

/**
 * Points the image at its new revision, as one undoable step. The image may have moved
 * while the screenshot editor was open, so it is found by its old src if needed.
 * Returns false if the image is no longer in the document.
 */
export function replaceImageSrc(editor: Editor, oldSrc: string, posHint: number | undefined, newSrc: string): boolean {
  const isTarget = (pos: number | undefined) => {
    const node = pos != null ? editor.state.doc.nodeAt(pos) : null;
    return node?.type.name === 'image' && node.attrs.src === oldSrc;
  };
  let target = isTarget(posHint) ? posHint! : -1;
  if (target < 0) {
    editor.state.doc.descendants((node, pos) => {
      if (target < 0 && node.type.name === 'image' && node.attrs.src === oldSrc) target = pos;
      return target < 0;
    });
  }
  if (target < 0) return false;
  editor
    .chain()
    .command(({ tr }) => {
      tr.setNodeMarkup(target, undefined, { ...tr.doc.nodeAt(target)!.attrs, src: newSrc });
      return true;
    })
    .setNodeSelection(target)
    .run();
  return true;
}
