import { Router } from 'express';
import * as images from '../controllers/images.controller.ts';
import { upload } from '../middlewares/upload.ts';

export const imageRoutes = Router()
  .post('/images', upload.single('file'), images.uploadImage)
  .get('/images/:id/original', images.getOriginal)
  .get('/images/:id/r/:rev/meta', images.getRevisionInfo)
  .get('/images/:id/r/:rev/base', images.getBase)
  .get('/images/:id/r/:rev', images.getFlattened)
  .post('/images/:id/revisions', images.createRevision);
