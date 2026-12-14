// Every URL the server answers. Each *.routes.ts file maps the paths of one resource to
// its controller, with full paths, so searching for a URL finds its route.
import express, { Router } from 'express';
import { JSON_BODY_LIMIT } from '../constants.ts';
import { events, printPage } from '../controllers/system.controller.ts';
import { errorHandler } from '../middlewares/error-handler.ts';
import { localOnly } from '../middlewares/local-only.ts';
import { docRoutes } from './docs.routes.ts';
import { exportRoutes } from './exports.routes.ts';
import { imageRoutes } from './images.routes.ts';
import { importRoutes } from './imports.routes.ts';

/** Everything under /api. */
export const apiRouter = Router()
  .use(express.json({ limit: JSON_BODY_LIMIT }))
  .use(docRoutes, imageRoutes, importRoutes, exportRoutes)
  .get('/events', events)
  .use(errorHandler);

/** Under /internal: the print page, reachable only from this machine (headless Chrome). */
export const internalRouter = Router().get('/print/:token', localOnly, printPage);
