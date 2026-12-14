// Visual constants for annotations, and the size rules that depend on them.
import type { ImageEdits, Rect, Size, StrokeWidth, TextAnnotation } from './types.ts';

export const EMPTY_EDITS: ImageEdits = { crop: null, annotations: [] };

export const COLORS = [
  { name: 'Red', value: '#D9412F' },
  { name: 'Amber', value: '#E3A21A' },
  { name: 'Olive', value: '#4C5D44' },
  { name: 'Blue', value: '#2C6BD9' },
  { name: 'Black', value: '#1A1A1A' },
  { name: 'White', value: '#FFFFFF' },
];

export const BLUR_STRENGTHS = { light: 10, medium: 18, strong: 30 } as const;

/** Stroke width as a share of the image's longer side, so "medium" looks the same on any screenshot. */
const STROKE_SHARE: Record<StrokeWidth, number> = { thin: 0.0015, medium: 0.0025, thick: 0.004 };

export const TEXT_FONT = "Geist, 'Geist Fallback', system-ui, sans-serif";
/** Line height, in em. */
export const TEXT_LINE = 1.3;
/** Padding inside a text label, in em. */
export const TEXT_PAD = 0.35;

/** Stroke width in image pixels. */
export function strokePx(stroke: StrokeWidth, img: Size): number {
  const longSide = Math.max(img.width, img.height);
  return Math.max(2, Math.round(longSide * STROKE_SHARE[stroke] * 10) / 10);
}

/** The visible window of the image: the crop, or the whole image. */
export function viewRect(edits: ImageEdits, img: Size): Rect {
  return edits.crop ?? { x: 0, y: 0, w: img.width, h: img.height };
}

/** The box a text label occupies, including its padding. Used for the label background and for hit testing. */
export function textBox(a: TextAnnotation): Rect {
  const lines = a.text.split('\n');
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const pad = a.size * TEXT_PAD;
  // Before the editor has measured the text, estimate from the character count.
  const textWidth = a.w && a.w > 0 ? a.w : longest * a.size * 0.56;
  return { x: a.x, y: a.y, w: textWidth + pad * 2, h: lines.length * a.size * TEXT_LINE + pad * 2 };
}
