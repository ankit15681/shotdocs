// The vector layer of an edited screenshot (rectangles, ellipses, arrows, text).
// ONE function draws it for the editor, the document view and the PDF, so annotations
// land in exactly the same place everywhere. Blur and crop are never part of it:
// they are baked into the pixels on the server.
import type { ArrowAnnotation, ImageEdits, Size, TextAnnotation } from './types.ts';
import { TEXT_FONT, TEXT_LINE, TEXT_PAD, strokePx, textBox, viewRect } from './style.ts';

/** Escapes text for use inside HTML or SVG, in element content or a quoted attribute. */
export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Rounds to 2 decimals so the SVG stays short and identical between runs. */
const n = (v: number) => String(Math.round(v * 100) / 100);

export function annotationSvgElements(edits: ImageEdits, img: Size): string {
  const out: string[] = [];
  for (const a of edits.annotations) {
    switch (a.type) {
      case 'rect':
      case 'ellipse': {
        const sw = strokePx(a.stroke, img);
        const fill = a.fill === 'tint' ? `fill="${escapeXml(a.color)}" fill-opacity="0.14"` : 'fill="none"';
        const stroke = `stroke="${escapeXml(a.color)}" stroke-width="${n(sw)}"`;
        out.push(
          a.type === 'rect'
            ? `<rect x="${n(a.x)}" y="${n(a.y)}" width="${n(a.w)}" height="${n(a.h)}" rx="${n(sw * 1.5)}" ${fill} ${stroke}/>`
            : `<ellipse cx="${n(a.x + a.w / 2)}" cy="${n(a.y + a.h / 2)}" rx="${n(a.w / 2)}" ry="${n(a.h / 2)}" ${fill} ${stroke}/>`,
        );
        break;
      }
      case 'arrow':
        out.push(arrowSvg(a, strokePx(a.stroke, img)));
        break;
      case 'text':
        out.push(textSvg(a));
        break;
      case 'blur':
        break; // baked into pixels, not drawn as a vector
    }
  }
  return out.join('');
}

/** A standalone SVG of the vector layer, sized to the visible (cropped) window. */
export function overlaySvg(edits: ImageEdits, img: Size, attrs = ''): string {
  const v = viewRect(edits, img);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(v.x)} ${n(v.y)} ${n(v.w)} ${n(v.h)}" preserveAspectRatio="none" ${attrs}>${annotationSvgElements(edits, img)}</svg>`;
}

export function hasVectorLayer(edits: ImageEdits): boolean {
  return edits.annotations.some((a) => a.type !== 'blur');
}

function arrowSvg(a: ArrowAnnotation, sw: number): string {
  const angle = Math.atan2(a.y2 - a.y1, a.x2 - a.x1);
  const color = escapeXml(a.color);
  // The shaft stops short of the tip so it does not poke through the head.
  const shaftEnd = { x: a.x2 - sw * 3.2 * Math.cos(angle), y: a.y2 - sw * 3.2 * Math.sin(angle) };
  const headLength = sw * 4.5;
  const spread = Math.PI / 7;
  const corner = (side: number) => `${n(a.x2 - headLength * Math.cos(angle + side * spread))},${n(a.y2 - headLength * Math.sin(angle + side * spread))}`;
  const head = `${n(a.x2)},${n(a.y2)} ${corner(-1)} ${corner(1)}`;
  return (
    `<line x1="${n(a.x1)}" y1="${n(a.y1)}" x2="${n(shaftEnd.x)}" y2="${n(shaftEnd.y)}" stroke="${color}" stroke-width="${n(sw)}" stroke-linecap="round"/>` +
    `<polygon points="${head}" fill="${color}" stroke="${color}" stroke-width="${n(sw * 0.6)}" stroke-linejoin="round"/>`
  );
}

function textSvg(a: TextAnnotation): string {
  const box = textBox(a);
  const pad = a.size * TEXT_PAD;
  const background = a.background
    ? `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" rx="${n(a.size * 0.3)}" fill="${escapeXml(a.color)}"/>`
    : '';
  const color = a.background ? readableOn(a.color) : escapeXml(a.color);
  const lines = a.text
    .split('\n')
    .map((line, i) => `<tspan x="${n(a.x + pad)}" y="${n(a.y + pad + a.size * (0.95 + i * TEXT_LINE))}">${escapeXml(line) || ' '}</tspan>`)
    .join('');
  return `${background}<text font-family="${escapeXml(TEXT_FONT)}" font-size="${n(a.size)}" font-weight="600" fill="${color}" xml:space="preserve">${lines}</text>`;
}

/** Black or white, whichever reads better on the given background colour. */
function readableOn(hex: string): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return '#FFFFFF';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1A1A1A' : '#FFFFFF';
}
