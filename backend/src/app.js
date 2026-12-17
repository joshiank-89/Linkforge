import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createDeleteLinkRouter, hashDeletionToken } from './routes/delete-link.js';
import { isAllowedCode, parseHttpUrl, parseOrigin } from './validation.js';

const defaultFrontendDir = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));

export function createApp({
  links,
  publicBaseUrl,
  frontendDir = defaultFrontendDir,
  linkDeleteToken,
} = {}) {
  const app = express();
  const publicOrigin = publicBaseUrl === undefined ? undefined : parseOrigin(publicBaseUrl);

  if (publicOrigin === null) {
    throw new Error('PUBLIC_BASE_URL must be an HTTP(S) origin, such as https://links.example.com.');
  }

  app.disable('x-powered-by');

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/links', express.json({ limit: '16kb' }), async (req, res) => {
    const url = parseHttpUrl(req.body?.url);
    const alias = req.body?.alias;

    if (!url) {
      return res.status(400).json({ error: 'Enter an absolute HTTP or HTTPS URL without credentials.' });
    }

    if (alias !== undefined && !isAllowedCode(alias)) {
      return res.status(400).json({ error: 'Use an unreserved alias with 3 to 32 letters, numbers, hyphens, or underscores.' });
    }

    const origin = publicOrigin ?? parseOrigin(`${req.protocol}://${req.get('host') ?? ''}`);
    if (!origin) {
      return res.status(400).json({ error: 'The request host is invalid.' });
    }

    const destination = url.href;
    const deletionToken = randomBytes(32).toString('base64url');
    const code = await links.create(destination, alias, hashDeletionToken(deletionToken).toString('hex'));
    if (code === null) {
      return res.status(409).json({ error: 'That alias is already in use.' });
    }

    return res.set({ 'Link-Deletion-Token': deletionToken, 'Cache-Control': 'no-store' })
      .status(201).json({ code, url: destination, shortUrl: `${origin}/${code}` });
  });

  app.use('/api/links', createDeleteLinkRouter(links, linkDeleteToken));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (frontendDir) {
    app.use(express.static(frontendDir, { redirect: false }));
  }

  app.get('/:code', async (req, res) => {
    const { code } = req.params;
    const destination = isAllowedCode(code) ? await links.find(code) : undefined;
    if (!destination) {
      return res.status(404).json({ error: 'Short link not found.' });
    }

    return res.redirect(302, destination);
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Page not found.' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' });
    }
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'The request body or URL is invalid.' });
    }

    console.error(error);
    return res.status(500).json({ error: 'The server could not complete the request.' });
  });

  return app;
}
