import { createApp } from './app.js';
import { config } from './config.js';
import { createDatabase } from './db/index.js';

const database = createDatabase(config.DATABASE_PATH);
const app = createApp({
  database,
  webOrigin: config.WEB_ORIGIN,
  secureCookies: config.NODE_ENV === 'production',
});

const server = app.listen(config.PORT, () => {
  console.info(`API listening on port ${config.PORT}`);
});

function closeServer(): void {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on('SIGINT', closeServer);
process.on('SIGTERM', closeServer);
