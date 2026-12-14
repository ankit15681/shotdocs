// Code blocks inside a selection. A markdown code block holds plain text only, so the
// selection bar disables bold/italic/strike there and its code button turns the block
// back into normal paragraphs instead.
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { TextSelection, type EditorState } from '@tiptap/pm/state';

type Found = { pos: number; node: PMNode };

/** Every code block the selection touches: partly selected, wholly selected, or selected along with other blocks. */
export function codeBlocksInSelection(state: EditorState): Found[] {
  const { from, to, $from } = state.selection;
  const found: Found[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name !== 'codeBlock') return true;
    found.push({ pos, node });
    return false;
  });
  // A cursor (empty selection) inside a block is not covered by nodesBetween.
  if (!found.length) {
    for (let d = $from.depth; d > 0; d--) {
      if ($from.node(d).type.name === 'codeBlock') return [{ pos: $from.before(d), node: $from.node(d) }];
    }
  }
  return found;
}

/** True when every line of text in the selection is inside code blocks, so no formatting can apply. */
export function selectionIsAllCode(state: EditorState): boolean {
  const { from, to } = state.selection;
  let textblocks = 0;
  let code = 0;
  state.doc.nodesBetween(from, to, (node) => {
    if (!node.isTextblock) return true;
    textblocks++;
    if (node.type.name === 'codeBlock') code++;
    return false;
  });
  return textblocks > 0 && code === textblocks;
}

/**
 * Replaces each code block in the selection with one paragraph per line, as one undo
 * step, and selects the converted text so it can be formatted straight away.
 */
export function unwrapCodeBlocks(editor: Editor): boolean {
  const blocks = codeBlocksInSelection(editor.state);
  if (!blocks.length) return false;
  const { schema } = editor.state;
  const toParagraphs = (code: PMNode) => code.textContent.split('\n').map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line) : null));

  const tr = editor.state.tr;
  // Last block first, so earlier positions stay valid.
  for (const b of [...blocks].reverse()) tr.replaceWith(b.pos, b.pos + b.node.nodeSize, toParagraphs(b.node));

  // The new selection covers the converted text, and keeps the original selection's
  // ends where they lay outside the code (a selection that started in a paragraph above).
  const { from, to } = editor.state.selection;
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  const lastEnd = last.pos + last.node.nodeSize;
  const start = from < first.pos ? from : first.pos + 1;
  const end = to > lastEnd ? tr.mapping.map(to) : tr.mapping.map(lastEnd, -1) - 1;
  tr.setSelection(TextSelection.between(tr.doc.resolve(start), tr.doc.resolve(Math.max(start, end))));
  editor.view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
  return true;
}
