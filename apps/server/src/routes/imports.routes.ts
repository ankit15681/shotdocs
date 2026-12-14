import { Router } from 'express';
import { importDoc } from '../controllers/imports.controller.ts';
import { upload } from '../middlewares/upload.ts';

const files = upload.fields([
  { name: 'markdown', maxCount: 1 },
  { name: 'images', maxCount: 50 },
]);

export const importRoutes = Router().post('/import', files, importDoc);
