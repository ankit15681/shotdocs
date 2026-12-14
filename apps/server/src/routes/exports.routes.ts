import { Router } from 'express';
import * as exportsController from '../controllers/exports.controller.ts';

export const exportRoutes = Router()
  .post('/docs/:id/exports', exportsController.startExport)
  .get('/exports', exportsController.listExports)
  .post('/exports/:id/retry', exportsController.retry)
  .get('/exports/:id/download', exportsController.download);
