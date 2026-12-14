// Reading facts out of a markdown string.
import { IMAGE_SRC_IN_TEXT_RE, parseImageSrc } from '@shotdocs/shared';

/** The first heading, or the first line, without markdown syntax. */
export function titleFromMarkdown(md: string): string {
  const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/m.exec(md)?.[1];
  const firstLine = md.split('\n').find((l) => l.trim());
  const title = (heading ?? firstLine ?? '')
    .replace(/[*_`[\]\\]/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
  return title.slice(0, 120) || 'Untitled';
}

/** Every image revision the markdown links to, in order. */
export function imageRefs(markdown: string): { id: string; rev: number }[] {
  return [...markdown.matchAll(IMAGE_SRC_IN_TEXT_RE)].map((m) => parseImageSrc(m[0])!);
}
