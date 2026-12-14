// Markdown → the HTML page that headless Chrome prints to PDF.
// The output depends only on the markdown and title, which is what makes exports repeatable.
import { Marked, type Token, type Tokens } from 'marked';
import { IMAGE_SRC_IN_TEXT_RE, annotationSvgElements, escapeXml as esc, imageBaseSrc, parseImageSrc, viewRect, type ImageEdits } from '@shotdocs/shared';
import { getImageRow, getRevision } from '../../models/image.model.ts';
import { baked } from '../image-render.service.ts';
import { figureSize, mm } from './layout.ts';
import { PRINT_CSS } from './print-css.ts';

type Shot = { width: number; height: number; edits: ImageEdits; src: string };

/** Only this server may be loaded while printing: no network, so the PDF can't depend on it. */
const CSP = "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'unsafe-inline'";

export async function renderPrintHtml(markdown: string, title: string): Promise<string> {
  const shots = await loadShots(markdown);
  const marked = createMarked(shots);
  const tokens = marked.lexer(markdown);
  const parse = (list: Token[]) => marked.parser(Object.assign(list, { links: tokens.links }));
  const body = groupHeadings(tokens.filter((t) => t.type !== 'space'))
    .map((group) => (group.length === 1 && group[0].type !== 'heading' ? parse(group) : `<div class="keep">${parse(group)}</div>`))
    .join('\n');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><title>${esc(title)}</title>
<style>${PRINT_CSS}</style></head>
<body><main class="doc">${body}</main></body></html>`;
}

/**
 * Looks up every image revision the markdown pins and bakes its full-resolution raster
 * first, so the rendering below is synchronous.
 */
async function loadShots(markdown: string): Promise<Map<string, Shot>> {
  const shots = new Map<string, Shot>();
  const srcs = new Set([...markdown.matchAll(IMAGE_SRC_IN_TEXT_RE)].map((m) => m[0]));
  for (const src of srcs) {
    const ref = parseImageSrc(src)!;
    const row = getImageRow(ref.id);
    const rev = getRevision(ref.id, ref.rev);
    if (!row || !rev) continue;
    await baked(ref.id, ref.rev, 'full');
    shots.set(src, { width: row.width, height: row.height, edits: rev.edits, src: imageBaseSrc(ref.id, ref.rev, 'full') });
  }
  return shots;
}

/**
 * A heading and what follows it go in one group, printed inside a `break-inside: avoid`
 * box so a heading never ends a page alone. Only short blocks join the group: tables,
 * lists and code can be longer than a page, so they rely on `break-after: avoid` instead.
 */
function groupHeadings(blocks: Token[]): Token[][] {
  const groups: Token[][] = [];
  for (let i = 0; i < blocks.length; i++) {
    const group = [blocks[i]];
    if (blocks[i].type === 'heading') {
      while (blocks[i + 1]?.type === 'heading') group.push(blocks[++i]);
      const next = blocks[i + 1];
      if (next && ['paragraph', 'blockquote', 'hr'].includes(next.type)) group.push(blocks[++i]);
    }
    groups.push(group);
  }
  return groups;
}

function createMarked(shots: Map<string, Shot>): Marked {
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      // Raw HTML in a document is shown as text, never run in the print browser.
      html: (token) => (token.block ? `<p>${esc(token.text)}</p>` : esc(token.text)),
      image(token) {
        const shot = shots.get(token.href);
        // Anything not stored in the app is not fetched: the PDF must not depend on the network.
        return shot ? figureHtml(shot, token.text) : `<span class="missing">Image not included: ${esc(token.href)}</span>`;
      },
      paragraph(token) {
        const inner = this.parser.parseInline(token.tokens);
        return isImageOnly(token) ? inner + '\n' : `<p>${inner}</p>\n`;
      },
      checkbox: ({ checked }) => `<span class="cb${checked ? ' on' : ''}" role="img" aria-label="${checked ? 'done' : 'not done'}"></span> `,
      link(token) {
        return `<a href="${esc(token.href)}">${this.parser.parseInline(token.tokens)}</a>`;
      },
      table(token) {
        const cell = (tag: string, c: Tokens.TableCell, i: number) => `<${tag}${align(token.align[i])}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const head = token.header.map((c, i) => cell('th', c, i)).join('');
        const rows = token.rows.map((r) => `<tr>${r.map((c, i) => cell('td', c, i)).join('')}</tr>`).join('');
        return `<div class="table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });
  return marked;
}

/** A screenshot at its exact printed size, with the vector annotations laid over it in the same coordinates. */
function figureHtml(shot: Shot, alt: string): string {
  const img = { width: shot.width, height: shot.height };
  const v = viewRect(shot.edits, img);
  const size = figureSize(v.w, v.h);
  const vector = annotationSvgElements(shot.edits, img);
  const overlay = vector
    ? `<svg class="overlay" xmlns="http://www.w3.org/2000/svg" viewBox="${v.x} ${v.y} ${v.w} ${v.h}" preserveAspectRatio="none" aria-hidden="true">${vector}</svg>`
    : '';
  return `<figure class="shot"><span class="frame" style="width:${mm(size.w)};height:${mm(size.h)}"><img src="${esc(shot.src)}" alt="${esc(alt)}">${overlay}</span></figure>`;
}

/** A paragraph holding only an image prints as a figure, without a <p> around it. */
function isImageOnly(p: Tokens.Paragraph): boolean {
  const meaningful = p.tokens.filter((t) => !(t.type === 'text' && !t.raw.trim()) && t.type !== 'br');
  return meaningful.length === 1 && meaningful[0].type === 'image';
}

function align(a: 'left' | 'right' | 'center' | null): string {
  return a ? ` style="text-align:${a}"` : '';
}
