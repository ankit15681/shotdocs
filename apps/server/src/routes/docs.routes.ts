import { Router } from 'express';
import * as docs from '../controllers/docs.controller.ts';

export const docRoutes = Router()
  .get('/docs', docs.listDocs)
  .post('/docs', docs.createDoc)
  .get('/docs/:id', docs.getDoc)
  .put('/docs/:id', docs.saveDoc)
  .delete('/docs/:id', docs.deleteDoc)
  .get('/docs/:id/versions', docs.listVersions)
  .get('/docs/:id/versions/:vid', docs.getVersion)
  .post('/docs/:id/versions/:vid/restore', docs.restoreVersion);
