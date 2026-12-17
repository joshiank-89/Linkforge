import { createApp } from './app.js';
import { createDatabasePool } from './database.js';
import { createLinkStore } from './link-store.js';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be an integer from 0 to 65535.');
}

const database = createDatabasePool();
database.on('error', (error) => console.error(error));

const app = createApp({
  links: createLinkStore(database),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || undefined,
  linkDeleteToken: process.env.LINK_DELETE_TOKEN,
});

try {
  await database.query('SELECT code, url, deletion_token_hash FROM public.links LIMIT 0');
} catch (error) {
  await database.end();
  throw error;
}

const server = app.listen(port, host, async (error) => {
  if (error) {
    console.error(error.message);
    process.exitCode = 1;
    await database.end();
    return;
  }

  console.log(`Linkforge listening on ${host}, port ${server.address().port}`);
});
