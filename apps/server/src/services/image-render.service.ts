// Rasters of an edited screenshot, made with sharp and cached on disk by (image, revision, width).
//   baked     – blur and crop applied to the real pixels; the app draws vectors on top
//   flattened – baked plus the vector annotations burned in, for use outside the app
// Blur is applied to pixels, not layered on top, so blurred text is gone rather than hidden.
import fs from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions, type Sharp } from 'sharp';
import { hasVectorLayer, overlaySvg, viewRect, type BlurAnnotation, type ImageEdits } from '@shotdocs/shared';
import { CACHE_DIR } from '../constants.ts';
import { getImageRow, getRevision } from '../models/image.model.ts';
import { NotFoundError } from '../utils/errors.ts';
import { originalPath } from './image-storage.service.ts';

fs.mkdirSync(CACHE_DIR, { recursive: true });

export type Raster = { file: string; mime: string; width: number; height: number };

/** Bakes in progress, so two requests for the same file share one. */
const inflight = new Map<string, Promise<Raster>>();

/** `width` shrinks the result for screens; 'full' keeps every original pixel (used by the PDF). */
export function baked(imageId: string, rev: number, width: number | 'full'): Promise<Raster> {
  const key = `${imageId}-r${rev}-${width}`;
  let p = inflight.get(key);
  if (!p) {
    p = bake(imageId, rev, width, key).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

export async function flattened(imageId: string, rev: number): Promise<Raster> {
  const base = await baked(imageId, rev, 'full');
  const edits = getRevision(imageId, rev)!.edits;
  if (!hasVectorLayer(edits)) return base;
  const file = base.file.replace(/(\.\w+)$/, '-flat$1');
  if (!fs.existsSync(file)) {
    const svg = overlaySvg(edits, getImageRow(imageId)!, `width="${base.width}" height="${base.height}"`);
    await writeAtomically(
      file,
      sharp(base.file)
        .composite([{ input: Buffer.from(svg), left: 0, top: 0 }])
        .toFormat(base.mime === 'image/jpeg' ? 'jpeg' : 'png'),
    );
  }
  return { ...base, file };
}

async function bake(imageId: string, rev: number, width: number | 'full', key: string): Promise<Raster> {
  const img = getImageRow(imageId);
  const revision = getRevision(imageId, rev);
  if (!img || !revision) throw new NotFoundError('Image not found');

  const jpeg = img.mime === 'image/jpeg';
  const view = viewRect(revision.edits, img);
  const outW = width === 'full' ? view.w : Math.min(view.w, Math.max(64, Math.round(width)));
  const outH = Math.round((view.h * outW) / view.w);
  const result: Raster = { file: path.join(CACHE_DIR, `${key}.${jpeg ? 'jpg' : 'png'}`), mime: jpeg ? 'image/jpeg' : 'image/png', width: outW, height: outH };
  if (fs.existsSync(result.file)) return result;

  let pipeline = await withBlursApplied(originalPath(img), img, revision.edits, jpeg);
  pipeline = pipeline.extract({ left: view.x, top: view.y, width: view.w, height: view.h });
  if (outW !== view.w) pipeline = pipeline.resize(outW, outH, { kernel: 'lanczos3' });
  // Fixed encoder settings keep the bytes identical between runs.
  pipeline = jpeg ? pipeline.jpeg({ quality: 92, mozjpeg: false }) : pipeline.png({ compressionLevel: 6, adaptiveFiltering: false });
  await writeAtomically(result.file, pipeline);
  return result;
}

/** The original with every blur region replaced by blurred pixels. */
async function withBlursApplied(src: string, img: { width: number; height: number }, edits: ImageEdits, jpeg: boolean): Promise<Sharp> {
  const blurs = edits.annotations.filter((a): a is BlurAnnotation => a.type === 'blur');
  if (!blurs.length) return sharp(src);
  const patches: OverlayOptions[] = [];
  for (const b of blurs) patches.push({ input: await blurredPatch(src, img, b), left: b.x, top: b.y });
  return sharp(
    await sharp(src)
      .composite(patches)
      .toFormat(jpeg ? 'jpeg' : 'png')
      .toBuffer(),
  );
}

/**
 * Blurs a window larger than the region, then keeps the inside. The edges then match the
 * browser's SVG blur in the editor, which also samples the pixels around the region.
 */
function blurredPatch(src: string, img: { width: number; height: number }, b: BlurAnnotation): Promise<Buffer> {
  const pad = Math.ceil(b.strength * 3);
  const left = Math.max(0, b.x - pad);
  const top = Math.max(0, b.y - pad);
  const width = Math.min(img.width, b.x + b.w + pad) - left;
  const height = Math.min(img.height, b.y + b.h + pad) - top;
  return sharp(src)
    .extract({ left, top, width, height })
    .blur(b.strength)
    .extract({ left: b.x - left, top: b.y - top, width: b.w, height: b.h })
    .toBuffer();
}

/** Write to a temp file and rename, so a half-written file is never served. */
async function writeAtomically(file: string, pipeline: Sharp) {
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    await pipeline.toFile(tmp);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  fs.renameSync(tmp, file);
}
