import { Extension, type Extensions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { TableKit } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ShotNodeView } from './ShotNodeView.tsx';

export type EditImageRequest = { src: string; getPos: () => number | undefined };

export type ShotOptions = { onEdit: ((req: EditImageRequest) => void) | null };

/** Markdown image node rendered as an annotated screenshot (crop, blur, shapes). */
export const Shot = Image.extend<ShotOptions & Record<string, any>>({
  draggable: true,
  addOptions() {
    return { ...this.parent?.(), inline: false, allowBase64: false, onEdit: null };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ShotNodeView);
  },
});

/**
 * The markdown serializer escapes every &, < and > as HTML entities, which turns
 * "SSO & SAML" into "SSO &amp; SAML" in the stored file. Only escape where the
 * character could actually be read as an entity or an HTML tag.
 */
const ReadableMarkdownText = Extension.create({
  name: 'readableMarkdownText',
  onCreate() {
    const manager = this.editor.markdown as any;
    if (!manager?.encodeTextForMarkdown) return;
    manager.encodeTextForMarkdown = function (text: string, node: any, parent: any) {
      const inCode = (parent?.type != null && this.codeTypes.has(parent.type)) || (node.marks ?? []).some((m: any) => this.codeTypes.has(typeof m === 'string' ? m : m.type));
      if (inCode) return text;
      const safe = text
        .replace(/&(?=#?[A-Za-z0-9]+;)/g, '&amp;')
        .replace(/<(?=[A-Za-z/!?])/g, '&lt;')
        .replace(/^>/, '&gt;');
      return this.escapeMarkdownSyntax(safe);
    };
  },
});

export function buildExtensions(opts: { onEditImage?: (req: EditImageRequest) => void; placeholder?: boolean } = {}): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      underline: false, // markdown has no underline
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer', target: null } },
      codeBlock: { HTMLAttributes: { spellcheck: 'false' } },
    }),
    TableKit.configure({ table: { resizable: false } }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Shot.configure({ onEdit: opts.onEditImage ?? null }),
    Markdown.configure({ indentation: { style: 'space', size: 2 } }),
    ReadableMarkdownText,
    ...(opts.placeholder
      ? [Placeholder.configure({ placeholder: ({ node }) => (node.type.name === 'heading' ? 'Heading' : 'Write, or type / for blocks…') })]
      : []),
  ];
}
