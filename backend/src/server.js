import { createApp } from './app.js';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be an integer from 0 to 65535.');
}

const app = createApp({
  dataFile: process.env.DATA_FILE || undefined,
  publicBaseUrl: process.env.PUBLIC_BASE_URL || undefined,
  linkDeleteToken: process.env.LINK_DELETE_TOKEN,
});

const server = app.listen(port, host, (error) => {
  if (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  console.log(`Linkforge listening on ${host}, port ${server.address().port}`);
});
