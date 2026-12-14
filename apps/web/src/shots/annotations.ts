// What the screenshot editor works with: tools, the current drawing style, and pure
// functions that create and change annotations. Nothing here touches React.
import { BLUR_STRENGTHS, COLORS, type Annotation, type ImageEdits, type Rect, type StrokeWidth } from '@shotdocs/shared';
import { clampRect, measureText, type Pt } from './geometry.ts';

export type Tool = 'select' | 'rect' | 'ellipse' | 'arrow' | 'text' | 'blur';

export const TOOL_LABEL: Record<Tool, string> = { select: 'Select', rect: 'Rectangle', ellipse: 'Ellipse', arrow: 'Arrow', text: 'Text', blur: 'Blur' };

/** Keyboard shortcut for each tool, plus C for crop. */
export const TOOL_KEYS: Record<string, Tool | 'crop'> = { v: 'select', r: 'rect', o: 'ellipse', a: 'arrow', t: 'text', b: 'blur', c: 'crop' };

/** Label font sizes as a share of the image's longer side. */
export const TEXT_SIZES = { S: 0.011, M: 0.015, L: 0.022 } as const;
export type TextSize = keyof typeof TEXT_SIZES;

export type Aspect = 'free' | '16:9' | '4:3' | '1:1';
export const ASPECTS: Record<Aspect, number | null> = { free: null, '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1 };

/** The settings new annotations are drawn with. Changing one also changes the selected annotation. */
export type Style = {
  color: string;
  stroke: StrokeWidth;
  fill: 'none' | 'tint';
  blur: number;
  textSize: TextSize;
  textBg: boolean;
};

export const DEFAULT_STYLE: Style = { color: COLORS[0].value, stroke: 'medium', fill: 'none', blur: BLUR_STRENGTHS.medium, textSize: 'M', textBg: true };

export const sameEdits = (a: ImageEdits, b: ImageEdits) => JSON.stringify(a) === JSON.stringify(b);

const newId = () => Math.random().toString(36).slice(2, 10);

export function textSizePx(size: TextSize, img: { width: number; height: number }): number {
  return Math.round(Math.max(img.width, img.height) * TEXT_SIZES[size]);
}

// ---- Changing the annotation list ---------------------------------------------------

export function addAnnotation(edits: ImageEdits, a: Annotation): ImageEdits {
  return { ...edits, annotations: [...edits.annotations, a] };
}

export function updateAnnotation(edits: ImageEdits, id: string, patch: Partial<Annotation>): ImageEdits {
  return { ...edits, annotations: edits.annotations.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a)) };
}

export function removeAnnotation(edits: ImageEdits, id: string): ImageEdits {
  return { ...edits, annotations: edits.annotations.filter((a) => a.id !== id) };
}

// ---- Single annotations ----------------------------------------------------------------

/** A new, zero-sized annotation at `p`, ready to be dragged out. */
export function createAnnotation(tool: Exclude<Tool, 'select'>, p: Pt, style: Style, img: { width: number; height: number }): Annotation {
  const id = newId();
  switch (tool) {
    case 'text': {
      const size = textSizePx(style.textSize, img);
      // Placed so the click lands on the first line of text.
      return { id, type: 'text', x: Math.round(p.x), y: Math.round(p.y - size * 0.8), text: '', color: style.color, size, background: style.textBg };
    }
    case 'arrow':
      return { id, type: 'arrow', x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: style.color, stroke: style.stroke };
    case 'blur':
      return { id, type: 'blur', x: p.x, y: p.y, w: 0, h: 0, strength: style.blur };
    default:
      return { id, type: tool, x: p.x, y: p.y, w: 0, h: 0, color: style.color, stroke: style.stroke, fill: style.fill };
  }
}

/** The patch that moves an annotation by (dx, dy). */
export function moveBy(a: Annotation, dx: number, dy: number): Partial<Annotation> {
  return a.type === 'arrow' ? { x1: a.x1 + dx, y1: a.y1 + dy, x2: a.x2 + dx, y2: a.y2 + dy } : { x: a.x + dx, y: a.y + dy };
}

/** True if the annotation was clicked rather than dragged out (smaller than `minPx`). */
export function isTiny(a: Annotation, minPx: number): boolean {
  if (a.type === 'arrow') return Math.hypot(a.x2 - a.x1, a.y2 - a.y1) < minPx;
  if (a.type === 'text') return false;
  return a.w < minPx && a.h < minPx;
}

/** A clicked (not dragged) shape gets a default size around the click, scaled to the visible area. */
export function defaultSize(a: Annotation, view: Rect): Partial<Annotation> {
  const s = Math.round(Math.min(view.w, view.h) * 0.18);
  if (a.type === 'arrow') return { x2: a.x1 + s, y2: a.y1 - s * 0.6 };
  if (a.type === 'text') return {};
  return { x: a.x - s / 2, y: a.y - s / 3, w: s, h: Math.round((s * 2) / 3) };
}

/** Rounds to whole image pixels (and keeps boxes inside the image), so stored numbers stay tidy. */
export function tidy(a: Annotation, W: number, H: number): Annotation {
  if (a.type === 'arrow') return { ...a, x1: Math.round(a.x1), y1: Math.round(a.y1), x2: Math.round(a.x2), y2: Math.round(a.y2) };
  if (a.type === 'text') return { ...a, x: Math.round(a.x), y: Math.round(a.y) };
  return { ...a, ...clampRect(a, W, H) };
}

/** Which properties a style change sets on an annotation of this type. */
export function stylePatch(a: Annotation, change: Partial<Style>, img: { width: number; height: number }): Partial<Annotation> {
  const patch: Record<string, unknown> = {};
  const isShape = a.type === 'rect' || a.type === 'ellipse';
  if (change.color && a.type !== 'blur') patch.color = change.color;
  if (change.stroke && (isShape || a.type === 'arrow')) patch.stroke = change.stroke;
  if (change.fill && isShape) patch.fill = change.fill;
  if (change.blur && a.type === 'blur') patch.strength = change.blur;
  if (a.type === 'text') {
    if (change.textSize) {
      const size = textSizePx(change.textSize, img);
      Object.assign(patch, { size, w: Math.round(measureText(a.text, size)) });
    }
    if (change.textBg !== undefined) patch.background = change.textBg;
  }
  return patch as Partial<Annotation>;
}

/** The style values an annotation has, to show in the property bar when it is selected. */
export function styleOf(a: Annotation): Partial<Style> {
  switch (a.type) {
    case 'rect':
    case 'ellipse':
      return { color: a.color, stroke: a.stroke, fill: a.fill };
    case 'arrow':
      return { color: a.color, stroke: a.stroke };
    case 'text':
      return { color: a.color, textBg: a.background };
    case 'blur':
      return { blur: a.strength };
  }
}

/** The name shown in the layer list. */
export function layerLabel(a: Annotation): string {
  if (a.type === 'text') return `Text · ${a.text.split('\n')[0] || 'empty'}`;
  return TOOL_LABEL[a.type];
}
