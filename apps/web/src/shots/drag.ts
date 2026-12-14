// What a pointer drag on the canvas is doing, and where things go as the pointer moves.
import type { Annotation, ImageEdits, Rect } from '@shotdocs/shared';
import { clampRect, rectFromPoints, resizeRect, snapTo45, squareFrom, type Handle, type Pt } from './geometry.ts';
import { moveBy, type Tool } from './annotations.ts';

/** Annotation drags remember `before`, the edits to return to when the finished drag is undone. */
export type Drag =
  | { kind: 'create'; tool: Tool; id: string; start: Pt; before: ImageEdits }
  | { kind: 'move'; id: string; start: Pt; orig: Annotation; before: ImageEdits }
  | { kind: 'resize'; id: string; handle: Handle; orig: Annotation & Rect; before: ImageEdits }
  | { kind: 'arrow-end'; id: string; end: 1 | 2; before: ImageEdits }
  | { kind: 'crop-move'; start: Pt; orig: Rect }
  | { kind: 'crop-resize'; handle: Handle; orig: Rect }
  | { kind: 'crop-new'; start: Pt };

export type CropDrag = Extract<Drag, { kind: `crop-${string}` }>;
export type AnnotationDrag = Exclude<Drag, CropDrag>;

export const isCropDrag = (d: Drag): d is CropDrag => d.kind.startsWith('crop-');

/** The new crop frame, or null if the drag is still too small to count. */
export function cropDragTo(d: CropDrag, p: Pt, o: { ratio: number | null; W: number; H: number; minPx: number }): Rect | null {
  switch (d.kind) {
    case 'crop-move':
      return clampRect({ ...d.orig, x: d.orig.x + p.x - d.start.x, y: d.orig.y + p.y - d.start.y }, o.W, o.H);
    case 'crop-resize':
      return clampRect(resizeRect(d.orig, d.handle, p, o.ratio), o.W, o.H);
    case 'crop-new': {
      let r = rectFromPoints(d.start, p);
      if (o.ratio) r = { ...r, h: r.w / o.ratio };
      return r.w > o.minPx && r.h > o.minPx ? clampRect(r, o.W, o.H) : null;
    }
  }
}

/** The change to the dragged annotation. Shift keeps proportions (shapes) or snaps to 45° (arrows). */
export function annotationDragTo(d: AnnotationDrag, p: Pt, shift: boolean): Partial<Annotation> {
  switch (d.kind) {
    case 'create':
      if (d.tool === 'arrow') {
        const end = shift ? snapTo45(d.start, p) : p;
        return { x2: end.x, y2: end.y };
      }
      return shift ? squareFrom(d.start, p) : rectFromPoints(d.start, p);
    case 'move':
      return moveBy(d.orig, p.x - d.start.x, p.y - d.start.y);
    case 'resize':
      return resizeRect(d.orig, d.handle, p, shift ? d.orig.w / Math.max(1, d.orig.h) : null);
    case 'arrow-end':
      return d.end === 1 ? { x1: p.x, y1: p.y } : { x2: p.x, y2: p.y };
  }
}
