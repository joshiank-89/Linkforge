import { createDatabasePool } from '../src/database.js';
import { importLinks, readLegacyLinks } from '../src/legacy-links.js';

const defaultFile = new URL('../data/links.json', import.meta.url);
const links = await readLegacyLinks(process.argv[2] || process.env.DATA_FILE || defaultFile);
const database = createDatabasePool('DATABASE_URL_UNPOOLED');

try {
  const client = await database.connect();
  try {
    const imported = await importLinks(client, links);
    console.log(`Imported ${imported} of ${links.length} links. ${links.length - imported} already present.`);
  } finally {
    client.release();
  }
} finally {
  await database.end();
}
