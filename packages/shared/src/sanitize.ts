// Validation of image edits sent by a client, before they are stored.
import type { Annotation, ImageEdits, Rect, Size, StrokeWidth } from './types.ts';
import { BLUR_STRENGTHS } from './style.ts';

const MAX_ANNOTATIONS = 500;
const MAX_TEXT_LENGTH = 2000;

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => !!v && typeof v === 'object';
const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const color = (c: unknown) => (typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c) ? c.toUpperCase() : '#D9412F');
const stroke = (s: unknown): StrokeWidth => (s === 'thin' || s === 'thick' ? s : 'medium');
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Rounds a rectangle to whole pixels and keeps it inside the image. Null if any number is missing. */
function rectInside(r: unknown, img: Size): Rect | null {
  if (!isObject(r)) return null;
  const [x, y, w, h] = [r.x, r.y, r.w, r.h].map(finite);
  if ([x, y, w, h].some(Number.isNaN)) return null;
  const left = clamp(Math.round(x), 0, img.width - 1);
  const top = clamp(Math.round(y), 0, img.height - 1);
  return { x: left, y: top, w: clamp(Math.round(w), 1, img.width - left), h: clamp(Math.round(h), 1, img.height - top) };
}

function annotation(a: unknown, img: Size): Annotation | null {
  if (!isObject(a)) return null;
  const id = typeof a.id === 'string' && a.id.length <= 40 ? a.id : null;
  if (!id) return null;

  switch (a.type) {
    case 'rect':
    case 'ellipse': {
      const r = rectInside(a, img);
      return r && { id, type: a.type, ...r, color: color(a.color), stroke: stroke(a.stroke), fill: a.fill === 'tint' ? 'tint' : 'none' };
    }
    case 'blur': {
      const r = rectInside(a, img);
      const s = finite(a.strength);
      return r && { id, type: 'blur', ...r, strength: Number.isNaN(s) ? BLUR_STRENGTHS.medium : clamp(s, 2, 80) };
    }
    case 'arrow': {
      const [x1, y1, x2, y2] = [a.x1, a.y1, a.x2, a.y2].map(finite);
      if ([x1, y1, x2, y2].some(Number.isNaN)) return null;
      return { id, type: 'arrow', x1, y1, x2, y2, color: color(a.color), stroke: stroke(a.stroke) };
    }
    case 'text': {
      const [x, y, size, w] = [a.x, a.y, a.size, a.w].map(finite);
      if ([x, y, size].some(Number.isNaN) || typeof a.text !== 'string') return null;
      return {
        id,
        type: 'text',
        x,
        y,
        text: a.text.slice(0, MAX_TEXT_LENGTH),
        color: color(a.color),
        size: clamp(size, 6, 400),
        background: !!a.background,
        ...(Number.isNaN(w) ? {} : { w: Math.max(0, w) }),
      };
    }
    default:
      return null;
  }
}

/** Normalises and clamps edits from a client. Returns null if anything is malformed. */
export function sanitizeEdits(input: unknown, img: Size): ImageEdits | null {
  if (!isObject(input)) return null;

  const crop = input.crop == null ? null : rectInside(input.crop, img);
  if (input.crop != null && !crop) return null;

  if (!Array.isArray(input.annotations) || input.annotations.length > MAX_ANNOTATIONS) return null;
  const annotations: Annotation[] = [];
  for (const raw of input.annotations) {
    const a = annotation(raw, img);
    if (!a) return null;
    annotations.push(a);
  }
  return { crop, annotations };
}
