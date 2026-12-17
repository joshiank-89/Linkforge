import { readFile } from 'node:fs/promises';
import { isAllowedCode, parseHttpUrl } from './validation.js';

export async function readLegacyLinks(file) {
  const contents = await readFile(file, 'utf8');
  let data;

  try {
    data = JSON.parse(contents);
  } catch {
    throw new Error('The link data file contains invalid JSON.');
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('The link data file contains invalid link records.');
  }

  return Object.entries(data).map(([code, value]) => {
    const url = parseHttpUrl(value);
    if (!isAllowedCode(code) || !url) {
      throw new Error('The link data file contains invalid link records.');
    }
    return { code, url: url.href };
  });
}

export async function importLinks(client, links) {
  const records = JSON.stringify(links);
  await client.query('BEGIN');

  try {
    const { rows } = await client.query(
      `INSERT INTO public.links (code, url)
       SELECT code, url FROM jsonb_to_recordset($1::jsonb) AS source(code text, url text)
       ON CONFLICT (code) DO NOTHING RETURNING code`,
      [records],
    );

    const { rows: conflicts } = await client.query(
      `SELECT source.code
       FROM jsonb_to_recordset($1::jsonb) AS source(code text, url text)
       LEFT JOIN public.links AS saved ON saved.code = source.code
       WHERE saved.url IS DISTINCT FROM source.url
       LIMIT 1`,
      [records],
    );

    if (conflicts.length > 0) {
      throw new Error('An existing short code points to a different destination. Import rolled back.');
    }

    await client.query('COMMIT');
    return rows.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
