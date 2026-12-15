import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { isAllowedCode } from '../validation.js';

function hashToken(token) {
  return createHash('sha256').update(token).digest();
}

export function createDeleteLinkRouter(links, deleteToken) {
  const router = Router();
  const expectedToken = hashToken(deleteToken);

  router.delete('/:code', async (req, res) => {
    const token = /^Bearer +(\S+)$/i.exec(req.get('Authorization') ?? '')?.[1];
    if (!token || !timingSafeEqual(hashToken(token), expectedToken)) {
      return res.set('WWW-Authenticate', 'Bearer').status(401)
        .json({ error: 'A valid link deletion token is required.' });
    }

    const { code } = req.params;
    if (!isAllowedCode(code)) {
      return res.status(400).json({ error: 'The short link code is invalid.' });
    }

    if (!(await links.remove(code))) {
      return res.status(404).json({ error: 'Short link not found.' });
    }

    return res.status(204).end();
  });

  return router;
}
