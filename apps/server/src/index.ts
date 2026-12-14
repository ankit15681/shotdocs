// Starts the server: loads the sample documents on first run, listens, and shuts the
// PDF browser down cleanly on Ctrl-C. Settings come from constants.ts (and .env).
import { app } from './app.ts';
import { HOST, PORT, SAMPLES_DIR } from './constants.ts';
import { docCount } from './models/document.model.ts';
import { shutdownExports } from './services/export/queue.ts';
import { seedSamples } from './services/import.service.ts';

if (docCount() === 0) {
  await seedSamples(SAMPLES_DIR);
  console.log('Loaded the sample documents.');
}

const server = app.listen(PORT, HOST, () => {
  console.log(`ShotDocs is running at http://localhost:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    server.close();
    await shutdownExports();
    process.exit(0);
  });
}
