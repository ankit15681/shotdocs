// Dropping a .md file (or a folder holding one) anywhere on the window starts an import.
// Images dropped into the editor are handled by the editor itself, which marks the event
// as handled (defaultPrevented) first.
import { useEffect, useState } from 'react';
import { filesFromDrop, type RelFile } from './dropped-files.ts';

/** Returns whether files are being dragged over the window, for a visual cue. */
export function useMarkdownDrop(onFiles: (files: RelFile[]) => void): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    // dragenter/dragleave fire for every child element; count them to know when the drag leaves the window.
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = async (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      if (!e.dataTransfer || e.defaultPrevented) return;
      e.preventDefault();
      const files = await filesFromDrop(e.dataTransfer);
      if (files.some((f) => /\.(md|markdown)$/i.test(f.name))) onFiles(files);
    };

    const listeners = { dragenter: enter, dragleave: leave, dragover: over, drop } as const;
    for (const [name, fn] of Object.entries(listeners)) window.addEventListener(name, fn as EventListener);
    return () => {
      for (const [name, fn] of Object.entries(listeners)) window.removeEventListener(name, fn as EventListener);
    };
  }, [onFiles]);

  return dragging;
}
