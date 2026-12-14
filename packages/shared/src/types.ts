// Data shapes shared by the browser and the server.
// Every image edit is stored in ORIGINAL-image pixel coordinates, so the same numbers
// drive the editor canvas, the document preview and the PDF.

export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { width: number; height: number };

// ---- Screenshot annotations ---------------------------------------------------

export type StrokeWidth = 'thin' | 'medium' | 'thick';

type Base = { id: string };

export type RectAnnotation = Base &
  Rect & {
    type: 'rect' | 'ellipse';
    color: string;
    stroke: StrokeWidth;
    fill: 'none' | 'tint';
  };

export type ArrowAnnotation = Base & {
  type: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  stroke: StrokeWidth;
};

export type TextAnnotation = Base & {
  type: 'text';
  /** Top-left corner of the label box. */
  x: number;
  y: number;
  text: string;
  color: string;
  /** Font size in image pixels. */
  size: number;
  background: boolean;
  /** Width of the longest line in image pixels, measured by the editor so the server needs no font metrics. */
  w?: number;
};

export type BlurAnnotation = Base &
  Rect & {
    type: 'blur';
    /** Gaussian sigma in image pixels. */
    strength: number;
  };

export type Annotation = RectAnnotation | ArrowAnnotation | TextAnnotation | BlurAnnotation;

/** Everything about one saved version of a screenshot. The original pixels are never changed. */
export type ImageEdits = {
  /** The visible window onto the original, or null for the whole image. */
  crop: Rect | null;
  annotations: Annotation[];
};

// ---- Images -------------------------------------------------------------------

export type ImageMeta = Size & { id: string; name: string; mime: string };

export type ImageRevision = { imageId: string; rev: number; edits: ImageEdits; createdAt: string };

export type ImageRevisionInfo = ImageRevision & { image: ImageMeta; revCount: number };

// ---- Documents and versions -----------------------------------------------------

export type DocSummary = { id: string; title: string; updatedAt: string; rev: number; images?: number };
export type DocFull = DocSummary & { markdown: string };

export type VersionKind = 'text' | 'image' | 'restore' | 'import' | 'create';
export type VersionSummary = { id: number; docId: string; kind: VersionKind; title: string; label: string; createdAt: string; endedAt: string };

// ---- PDF exports ------------------------------------------------------------------

export type ExportStatus = 'queued' | 'rendering' | 'ready' | 'failed';

export type ExportJob = {
  id: string;
  docId: string;
  title: string;
  status: ExportStatus;
  /** 0..1, coarse steps. */
  progress: number;
  /** Content hash; also the PDF's file name. */
  hash: string;
  error?: string;
  /** True when an identical PDF already existed and was reused. */
  cached: boolean;
  createdAt: string;
  finishedAt?: string;
  pages?: number;
  bytes?: number;
};
