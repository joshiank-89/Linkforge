import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { isAllowedCode } from '../validation.js';

export function hashDeletionToken(token) {
  return createHash('sha256').update(token).digest();
}

export function createDeleteLinkRouter(links, deleteToken) {
  const router = Router();
  const operatorHash = deleteToken ? hashDeletionToken(deleteToken) : null;

  function unauthorized(res) {
    return res.set('WWW-Authenticate', 'Bearer').status(401)
      .json({ error: 'A valid link deletion token is required.' });
  }

  router.delete('/:code', async (req, res) => {
    const token = /^Bearer +(\S+)$/i.exec(req.get('Authorization') ?? '')?.[1];
    if (!token) {
      return unauthorized(res);
    }

    const { code } = req.params;
    if (!isAllowedCode(code)) {
      return res.status(400).json({ error: 'The short link code is invalid.' });
    }

    const tokenHash = hashDeletionToken(token);
    const isOperator = operatorHash !== null && timingSafeEqual(tokenHash, operatorHash);
    if (!await links.remove(code, isOperator ? null : tokenHash.toString('hex'))) {
      return isOperator ? res.status(404).json({ error: 'Short link not found.' }) : unauthorized(res);
    }

    return res.status(204).end();
  });

  return router;
}
