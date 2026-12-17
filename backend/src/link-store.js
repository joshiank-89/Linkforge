import { randomBytes } from 'node:crypto';
import { isAllowedCode } from './validation.js';

export function createLinkStore(database) {
  async function insert(code, url, deletionTokenHash) {
    const { rows } = await database.query(
      `INSERT INTO public.links (code, url, deletion_token_hash) VALUES ($1, $2, $3)
       ON CONFLICT (code) DO NOTHING RETURNING code`,
      [code, url, deletionTokenHash],
    );
    return rows[0]?.code ?? null;
  }

  return {
    async find(code) {
      const { rows } = await database.query('SELECT url FROM public.links WHERE code = $1', [code]);
      return rows[0]?.url;
    },

    async create(url, alias, deletionTokenHash = null) {
      if (alias !== undefined) {
        return insert(alias, url, deletionTokenHash);
      }

      for (let attempt = 0; attempt < 10; attempt += 1) {
        const code = randomBytes(6).toString('base64url');
        if (isAllowedCode(code) && await insert(code, url, deletionTokenHash)) {
          return code;
        }
      }

      throw new Error('Could not generate an available short link code.');
    },

    async remove(code, deletionTokenHash) {
      const { rows } = await database.query(
        `DELETE FROM public.links
         WHERE code = $1 AND ($2::text IS NULL OR deletion_token_hash = $2)
         RETURNING code`,
        [code, deletionTokenHash],
      );
      return rows.length > 0;
    },
  };
}
