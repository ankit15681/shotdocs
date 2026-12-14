// Multipart uploads, kept in memory: images are hashed and validated before anything is written.
import multer from 'multer';
import { MAX_IMAGE_BYTES, MAX_UPLOAD_FILES } from '../constants.ts';

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_UPLOAD_FILES } });
