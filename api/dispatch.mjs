import { createApp } from '../backend/src/app.js';
import { createDatabasePool } from '../backend/src/database.js';
import { createLinkStore } from '../backend/src/link-store.js';

const database = createDatabasePool();
database.on('error', (error) => console.error(error));

const app = createApp({
  links: createLinkStore(database),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || undefined,
  frontendDir: null,
  linkDeleteToken: process.env.LINK_DELETE_TOKEN,
});
app.set('trust proxy', 1);

export default app;
