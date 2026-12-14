// Keyboard shortcuts of the screenshot editor.
//   ⌘Z / ⇧⌘Z / ⌘Y  undo, redo        ⌘S  save          Esc  leave crop, deselect, close
//   V R O A T B C   pick a tool / crop                 Enter  apply crop, or edit the selected label
//   Backspace       delete selection                   Arrows nudge 1 px (10 with Shift)
import { useEffect } from 'react';
import { TOOL_KEYS } from './annotations.ts';
import type { ShotEditorState } from './useShotEditor.ts';

export function useShortcuts(ed: ShotEditorState) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Typing in the label editor or a number field is not a shortcut.
      if (ed.textEdit || (e.target as HTMLElement)?.closest?.('input, textarea')) return;
      if (e.metaKey || e.ctrlKey) commandKey(e);
      else if (!e.altKey) plainKey(e);
    };

    const commandKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (ed.mode === 'annotate') (e.shiftKey ? ed.redo : ed.undo)();
      } else if (key === 'y') {
        e.preventDefault();
        ed.redo();
      } else if (key === 's') {
        e.preventDefault();
        void ed.save();
      }
    };

    const plainKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (ed.mode === 'crop') ed.leaveCrop();
        else if (ed.selected) ed.setSelected(null);
        else ed.close();
        return;
      }
      if (ed.mode === 'crop') {
        if (e.key === 'Enter') ed.applyCrop();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && ed.selected) {
        e.preventDefault();
        ed.remove(ed.selected);
      } else if (e.key === 'Enter' && ed.sel?.type === 'text') {
        e.preventDefault();
        ed.startTextEdit(ed.sel.id, ed.edits);
      } else if (e.key.startsWith('Arrow') && ed.sel) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        ed.nudge(dx, dy);
      } else {
        const tool = TOOL_KEYS[e.key.toLowerCase()];
        if (tool === 'crop') ed.enterCrop();
        else if (tool) ed.setTool(tool);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}
