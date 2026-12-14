// Storing uploaded images: check the format, turn phone photos upright, keep the original
// file once per content hash, and record it in the database with an empty first revision.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { EMPTY_EDITS, imageSrc, type ImageMeta } from '@shotdocs/shared';
import { MAX_IMAGE_PIXELS, ORIGINALS_DIR } from '../constants.ts';
import { createImage } from '../models/image.model.ts';
import { HttpError } from '../utils/errors.ts';
import { newId } from '../utils/ids.ts';

fs.mkdirSync(ORIGINALS_DIR, { recursive: true });

const FORMATS: Record<string, { ext: string; mime: string }> = {
  png: { ext: 'png', mime: 'image/png' },
  jpeg: { ext: 'jpg', mime: 'image/jpeg' },
  webp: { ext: 'webp', mime: 'image/webp' },
  gif: { ext: 'gif', mime: 'image/gif' },
};

export function originalPath(image: { sha256: string; ext: string }): string {
  return path.join(ORIGINALS_DIR, `${image.sha256}.${image.ext}`);
}

/** Stores an uploaded file as a new image at revision 1. Throws 415 for anything that is not a supported image. */
export async function addImage(buf: Buffer, fileName: string): Promise<ImageMeta & { rev: number; src: string }> {
  const unsupported = () => new HttpError(415, 'Unsupported image. Use PNG, JPEG, WebP or GIF.');
  const meta = await sharp(buf, { limitInputPixels: MAX_IMAGE_PIXELS })
    .metadata()
    .catch(() => {
      throw unsupported();
    });
  const format = meta.format ? FORMATS[meta.format] : undefined;
  if (!format || !meta.width || !meta.height) throw unsupported();

  // Bake EXIF rotation in once, so the stored pixels are what people see.
  let pixels = buf;
  let { width, height } = meta;
  if (meta.orientation && meta.orientation > 1) {
    const rotated = await sharp(buf).rotate().toBuffer({ resolveWithObject: true });
    pixels = rotated.data;
    ({ width, height } = rotated.info);
  }

  const sha256 = crypto.createHash('sha256').update(pixels).digest('hex');
  const file = originalPath({ sha256, ext: format.ext });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file + '.tmp', pixels);
    fs.renameSync(file + '.tmp', file);
  }

  const id = newId('img');
  const name = path.basename(fileName || `image.${format.ext}`).slice(0, 120);
  createImage({ id, name, sha256, ext: format.ext, mime: format.mime, width, height }, EMPTY_EDITS);
  return { id, name, width, height, mime: format.mime, rev: 1, src: imageSrc(id, 1) };
}
