// The Express app: the API, the print page, fonts, and the built web app.
// Starting it (listening, seeding, shutdown) is index.ts's job.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { FONTS_DIR, WEB_DIST } from './constants.ts';
import { apiRouter, internalRouter } from './routes/index.ts';

export const app = express();
app.disable('x-powered-by');

app.use('/api', apiRouter);
app.use('/internal', internalRouter);
app.use('/fonts', express.static(FONTS_DIR, { immutable: true, maxAge: '1y' }));

// The single-page web app: static files, and index.html for any other path (/d/:id).
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api\/|\/internal\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
}
