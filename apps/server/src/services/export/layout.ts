// Page geometry of an exported PDF, in millimetres.

/** A4 with 18 mm top and 20 mm side and bottom margins. */
export const PAGE = { width: 210, height: 297, marginX: 20, marginTop: 18, marginBottom: 20 };

/** Width of the text column: 170 mm. */
export const CONTENT_W = PAGE.width - PAGE.marginX * 2;
/** Height of the text area: 259 mm. */
const CONTENT_H = PAGE.height - PAGE.marginTop - PAGE.marginBottom;
/** A screenshot is never taller than this, so it always fits on a page under its heading. */
const MAX_FIGURE_H = CONTENT_H - 42;

const MM_PER_CSS_PX = 25.4 / 96;

export function mm(v: number): string {
  return `${Math.round(v * 1000) / 1000}mm`;
}

/**
 * Printed size of a screenshot: at most the column width, never enlarged past 2x pixel
 * density (so it stays sharp), and never taller than MAX_FIGURE_H.
 */
export function figureSize(pxWidth: number, pxHeight: number): { w: number; h: number } {
  let w = Math.min(CONTENT_W, (pxWidth / 2) * MM_PER_CSS_PX);
  if ((w * pxHeight) / pxWidth > MAX_FIGURE_H) w = (MAX_FIGURE_H * pxWidth) / pxHeight;
  return { w, h: (w * pxHeight) / pxWidth };
}
