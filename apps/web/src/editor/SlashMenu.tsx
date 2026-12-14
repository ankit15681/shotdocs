// The "/" block menu: type / at the start of an empty line to insert a heading, list,
// table, image and so on. Arrow keys move, Enter or Tab picks, Esc closes.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';

type SlashItem = { key: string; label: string; hint: string; icon: string; run: (e: Editor) => void };

function slashItems(pickImage: () => void): SlashItem[] {
  return [
    { key: 'h1', label: 'Heading 1', hint: '# then space', icon: 'H1', run: (e) => e.chain().focus().setHeading({ level: 1 }).run() },
    { key: 'h2', label: 'Heading 2', hint: '## then space', icon: 'H2', run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
    { key: 'h3', label: 'Heading 3', hint: '### then space', icon: 'H3', run: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
    { key: 'bullet', label: 'Bulleted list', hint: '- then space', icon: '•', run: (e) => e.chain().focus().toggleBulletList().run() },
    { key: 'number', label: 'Numbered list', hint: '1. then space', icon: '1.', run: (e) => e.chain().focus().toggleOrderedList().run() },
    { key: 'task', label: 'Checklist', hint: '[ ] then space', icon: '☑', run: (e) => e.chain().focus().toggleTaskList().run() },
    { key: 'quote', label: 'Quote', hint: '> then space', icon: '❝', run: (e) => e.chain().focus().toggleBlockquote().run() },
    { key: 'code', label: 'Code block', hint: '``` then space', icon: '{}', run: (e) => e.chain().focus().toggleCodeBlock().run() },
    { key: 'table', label: 'Table', hint: '3 × 3 with header', icon: '▦', run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    { key: 'image', label: 'Image', hint: 'Upload, or paste / drop anywhere', icon: '▣', run: () => pickImage() },
    { key: 'hr', label: 'Divider', hint: '--- then enter', icon: '—', run: (e) => e.chain().focus().setHorizontalRule().run() },
  ];
}

/** "/" at the start of an empty line opens a block menu. */
export function SlashMenu({ editor, pickImage }: { editor: Editor; pickImage: () => void }) {
  const [state, setState] = useState<{ query: string; from: number; rect: DOMRect } | null>(null);
  const [index, setIndex] = useState(0);
  const items = useMemo(() => slashItems(pickImage), [pickImage]);
  const filtered = useMemo(
    () => (state ? items.filter((i) => `${i.label} ${i.key}`.toLowerCase().includes(state.query.toLowerCase())) : []),
    [items, state],
  );
  const ref = useRef({ filtered, index, state });
  ref.current = { filtered, index, state };

  useEffect(() => {
    const check = () => {
      const { selection } = editor.state;
      const { $from, empty } = selection;
      if (!empty || !editor.isEditable || $from.parent.type.name !== 'paragraph') return setState(null);
      const text = $from.parent.textContent;
      const m = /^\/([\w ]{0,20})$/.exec(text);
      if (!m || $from.parentOffset !== text.length) return setState(null);
      const coords = editor.view.coordsAtPos($from.pos);
      setState((prev) => {
        if (!prev || prev.query !== m[1]) setIndex(0);
        return { query: m[1], from: $from.start(), rect: new DOMRect(coords.left, coords.top, 0, coords.bottom - coords.top) };
      });
    };
    editor.on('transaction', check);
    return () => {
      editor.off('transaction', check);
    };
  }, [editor]);

  const choose = (item: SlashItem) => {
    const st = ref.current.state;
    if (!st) return;
    editor.chain().focus().deleteRange({ from: st.from, to: editor.state.selection.from }).run();
    setState(null);
    item.run(editor);
  };

  useEffect(() => {
    const dom = editor.view.dom;
    const onKey = (e: KeyboardEvent) => {
      const { state: st, filtered: list, index: i } = ref.current;
      if (!st || !list.length) return;
      if (e.key === 'ArrowDown') setIndex((i + 1) % list.length);
      else if (e.key === 'ArrowUp') setIndex((i - 1 + list.length) % list.length);
      else if (e.key === 'Enter' || e.key === 'Tab') choose(list[i]);
      else if (e.key === 'Escape') setState(null);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    dom.addEventListener('keydown', onKey, true);
    return () => dom.removeEventListener('keydown', onKey, true);
  });

  if (!state) return null;
  const top = Math.min(state.rect.bottom + 6, window.innerHeight - 330);
  return (
    <div className="slash" style={{ left: state.rect.left, top }} onMouseDown={(e) => e.preventDefault()} role="listbox" aria-label="Insert a block">
      {filtered.length === 0 && <div className="slash-empty">No matching blocks</div>}
      {filtered.map((item, i) => (
        <button key={item.key} type="button" className={`slash-item ${i === index ? 'on' : ''}`} onMouseEnter={() => setIndex(i)} onClick={() => choose(item)} role="option" aria-selected={i === index}>
          <span className="ic" aria-hidden="true">
            {item.icon}
          </span>
          <span>
            <span className="lbl">{item.label}</span>
            <span className="hint">{item.hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
