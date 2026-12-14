// Pure geometry for the screenshot editor. All values are in original-image pixels.
import { textBox, type Annotation, type Rect } from '@shotdocs/shared';

export type Pt = { x: number; y: number };

/** The eight resize handles, by compass direction. */
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** The rectangle between two corner points, whichever way they were dragged. */
export function rectFromPoints(a: Pt, b: Pt): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

export function contains(r: Rect, p: Pt): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** Where a handle sits on a rectangle. */
export function handlePoint(r: Rect, h: Handle): Pt {
  const x = h.includes('w') ? r.x : h.includes('e') ? r.x + r.w : r.x + r.w / 2;
  const y = h.includes('n') ? r.y : h.includes('s') ? r.y + r.h : r.y + r.h / 2;
  return { x, y };
}

/** Drags one handle of `orig` to `p`. With `ratio`, the result keeps that width/height ratio. */
export function resizeRect(orig: Rect, h: Handle, p: Pt, ratio: number | null): Rect {
  let x1 = orig.x, y1 = orig.y, x2 = orig.x + orig.w, y2 = orig.y + orig.h;
  if (h.includes('w')) x1 = p.x;
  if (h.includes('e')) x2 = p.x;
  if (h.includes('n')) y1 = p.y;
  if (h.includes('s')) y2 = p.y;
  const r = rectFromPoints({ x: x1, y: y1 }, { x: x2, y: y2 });
  if (!ratio) return r;

  // Edge handles: the other side follows, centred on the original.
  if (h === 'n' || h === 's') return { ...r, w: r.h * ratio, x: orig.x + orig.w / 2 - (r.h * ratio) / 2 };
  if (h === 'e' || h === 'w') return { ...r, h: r.w / ratio, y: orig.y + orig.h / 2 - r.w / ratio / 2 };
  // Corner handles: grow to the larger side, anchored at the opposite corner.
  const w = Math.max(r.w, r.h * ratio);
  const hh = w / ratio;
  return {
    x: h.includes('w') ? Math.min(orig.x + orig.w, x2) - w : x1,
    y: h.includes('n') ? Math.min(orig.y + orig.h, y2) - hh : y1,
    w,
    h: hh,
  };
}

/** Rounds to whole pixels and keeps the rectangle inside the image, at least 8 px each way. */
export function clampRect(r: Rect, W: number, H: number): Rect {
  const w = Math.max(8, Math.min(W, Math.round(r.w)));
  const h = Math.max(8, Math.min(H, Math.round(r.h)));
  return { x: Math.round(Math.max(0, Math.min(W - w, r.x))), y: Math.round(Math.max(0, Math.min(H - h, r.y))), w, h };
}

/** The largest rectangle with `ratio` that fits in `r`, centred on it and kept inside the image. */
export function fitRatio(r: Rect, ratio: number, W: number, H: number): Rect {
  let w = r.w, h = r.w / ratio;
  if (h > H) [h, w] = [H, H * ratio];
  if (w > W) [w, h] = [W, W / ratio];
  return clampRect({ x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }, W, H);
}

/** The bounding box of any annotation. */
export function bounds(a: Annotation): Rect {
  if (a.type === 'arrow') return rectFromPoints({ x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 });
  if (a.type === 'text') return textBox(a);
  return a;
}

/** Snaps the end of a line from `start` to the nearest 45° direction. */
export function snapTo45(start: Pt, end: Pt): Pt {
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(end.y - start.y, end.x - start.x) / step) * step;
  const len = Math.hypot(end.x - start.x, end.y - start.y);
  return { x: start.x + len * Math.cos(angle), y: start.y + len * Math.sin(angle) };
}

/** A square from `start` toward `p`, sized by the larger side. */
export function squareFrom(start: Pt, p: Pt): Rect {
  const s = Math.max(Math.abs(p.x - start.x), Math.abs(p.y - start.y));
  return { x: p.x < start.x ? start.x - s : start.x, y: p.y < start.y ? start.y - s : start.y, w: s, h: s };
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** Width in pixels of the longest line of a label, in the label font. */
export function measureText(text: string, size: number): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return 0;
  measureCtx.font = `600 ${size}px Geist, sans-serif`;
  return Math.max(...text.split('\n').map((line) => measureCtx!.measureText(line || ' ').width));
}
