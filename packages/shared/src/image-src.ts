// Image URLs. The markdown pins an immutable revision of an image:
//   ![alt](/api/images/img_x/r/3)

const IMAGE_SRC_RE = /^\/api\/images\/([A-Za-z0-9_-]+)\/r\/(\d+)$/;

/** Finds every pinned image link inside a markdown string. */
export const IMAGE_SRC_IN_TEXT_RE = /\/api\/images\/[A-Za-z0-9_-]+\/r\/\d+/g;

export function imageSrc(id: string, rev: number): string {
  return `/api/images/${id}/r/${rev}`;
}

/** The baked raster (blur and crop applied, no vector layer) at one of the offered widths. */
export function imageBaseSrc(id: string, rev: number, width: number | 'full'): string {
  return `/api/images/${id}/r/${rev}/base?w=${width}`;
}

export function parseImageSrc(src: string | null | undefined): { id: string; rev: number } | null {
  const m = src ? IMAGE_SRC_RE.exec(src) : null;
  return m ? { id: m[1], rev: Number(m[2]) } : null;
}
