// Floating menus over the document: text formatting on a selection (inside code blocks
// too, where only </> applies), and row/column controls inside a table.
import { Fragment, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { BubbleMenu } from '@tiptap/react/menus';
import { useEditorState } from '@tiptap/react';
import { Icon } from '../lib/icons.tsx';
import { Toggle } from '../ui/index.ts';
import { codeBlocksInSelection, selectionIsAllCode, unwrapCodeBlocks } from './codeBlocks.ts';

/** Bold, italic and strike: toggles that show whether the selection has the mark. */
const MARKS = [
  { label: 'Bold', state: 'bold', text: 'B', style: { fontWeight: 700 }, toggle: (e: Editor) => e.chain().focus().toggleBold().run() },
  { label: 'Italic', state: 'italic', text: 'i', style: { fontStyle: 'italic', fontFamily: 'Georgia, serif' }, toggle: (e: Editor) => e.chain().focus().toggleItalic().run() },
  { label: 'Strikethrough', state: 'strike', text: 'S', style: { textDecoration: 'line-through' }, toggle: (e: Editor) => e.chain().focus().toggleStrike().run() },
] as const;

const PLAIN_TEXT_NOTE = 'Code blocks are plain text in markdown. Use </> to turn the code back into text first.';

/** Formatting bar shown over a text selection. */
export function SelectionBubble({ editor }: { editor: Editor }) {
  const [linkMode, setLinkMode] = useState(false);
  const [href, setHref] = useState('');
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      code: e.isActive('code'),
      strike: e.isActive('strike'),
      link: e.isActive('link'),
      href: (e.getAttributes('link').href as string) ?? '',
      /** The selection touches a code block: the code button turns it back into text. */
      inCodeBlock: codeBlocksInSelection(e.state).length > 0,
      /** Only code is selected: no other formatting can apply. */
      allCode: selectionIsAllCode(e.state),
    }),
  });

  /** In a code block, </> means "no longer code": it turns the block into paragraphs. Elsewhere it toggles inline code. */
  const toggleCode = () => {
    if (s.inCodeBlock) unwrapCodeBlocks(editor);
    else editor.chain().focus().toggleCode().run();
  };

  const applyLink = () => {
    const url = href.trim();
    if (!url) editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else editor.chain().focus().extendMarkRange('link').setLink({ href: /^(https?:|mailto:|\/|#)/.test(url) ? url : `https://${url}` }).run();
    setLinkMode(false);
  };

  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: 'top', offset: 8 }}
      shouldShow={({ editor: e, from, to }) => {
        if (!e.isEditable || from === to) return false;
        return !e.isActive('image');
      }}
    >
      <div className="bubble" role="toolbar" aria-label="Text formatting" onMouseDown={(e) => e.target instanceof HTMLInputElement || e.preventDefault()}>
        {linkMode ? (
          <>
            <input
              autoFocus
              type="url"
              aria-label="Link address"
              placeholder="Paste a link and press Enter"
              value={href}
              onChange={(e) => setHref(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyLink();
                }
                if (e.key === 'Escape') {
                  setLinkMode(false);
                  editor.commands.focus();
                }
              }}
            />
            <button type="button" aria-label="Apply link" onClick={applyLink}>
              ↵
            </button>
          </>
        ) : (
          <>
            {MARKS.map((m) => (
              <Toggle
                key={m.label}
                aria-label={m.label}
                title={s.allCode ? PLAIN_TEXT_NOTE : m.label}
                pressed={s[m.state]}
                disabled={s.allCode}
                onClick={() => m.toggle(editor)}
                style={m.style}
              >
                {m.text}
              </Toggle>
            ))}
            <Toggle
              aria-label={s.inCodeBlock ? 'Turn code block into text' : 'Inline code'}
              title={s.inCodeBlock ? 'Turn the code block into normal text' : 'Inline code'}
              pressed={s.code || s.inCodeBlock}
              onClick={toggleCode}
              style={{ fontFamily: 'Geist Mono, monospace', fontSize: 12 }}
            >
              &lt;/&gt;
            </Toggle>
            <span className="sep" aria-hidden="true" />
            <Toggle
              aria-label="Link"
              title={s.allCode ? PLAIN_TEXT_NOTE : 'Link'}
              disabled={s.allCode}
              pressed={s.link}
              onClick={() => {
                setHref(s.href);
                setLinkMode(true);
              }}
            >
              <Icon name="link" size={15} />
            </Toggle>
          </>
        )}
      </div>
    </BubbleMenu>
  );
}

type TableAction = { text: string; label: string; run: (e: Editor) => void; danger?: boolean };

/** Grouped as add / remove / delete, with a divider between groups. */
const TABLE_ACTIONS: TableAction[][] = [
  [
    { text: '+ Row', label: 'Add row below', run: (e) => e.chain().focus().addRowAfter().run() },
    { text: '+ Column', label: 'Add column to the right', run: (e) => e.chain().focus().addColumnAfter().run() },
  ],
  [
    { text: '− Row', label: 'Delete row', run: (e) => e.chain().focus().deleteRow().run() },
    { text: '− Column', label: 'Delete column', run: (e) => e.chain().focus().deleteColumn().run() },
  ],
  [{ text: 'Delete table', label: 'Delete table', run: (e) => e.chain().focus().deleteTable().run(), danger: true }],
];

/** Row and column controls while the cursor is inside a table. */
export function TableBubble({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="tableMenu"
      options={{ placement: 'top-start', offset: 8 }}
      getReferencedVirtualElement={() => {
        const { $from } = editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === 'table') {
            const dom = editor.view.nodeDOM($from.before(d)) as HTMLElement | null;
            if (dom) return { getBoundingClientRect: () => dom.getBoundingClientRect() };
          }
        }
        return null;
      }}
      shouldShow={({ editor: e, from, to }) => e.isEditable && from === to && e.isActive('table')}
    >
      <div className="bubble light" role="toolbar" aria-label="Table" onMouseDown={(e) => e.preventDefault()}>
        {TABLE_ACTIONS.map((group, i) => (
          <Fragment key={i}>
            {i > 0 && <span className="sep" aria-hidden="true" />}
            {group.map((a) => (
              <button key={a.label} type="button" aria-label={a.label} onClick={() => a.run(editor)} style={a.danger ? { color: '#9A2A1E' } : undefined}>
                {a.text}
              </button>
            ))}
          </Fragment>
        ))}
      </div>
    </BubbleMenu>
  );
}
