import { applyMigrations, createDatabasePool } from '../src/database.js';

const database = createDatabasePool('DATABASE_URL_UNPOOLED');

try {
  await applyMigrations(database);
  console.log('Linkforge database schema is ready.');
} finally {
  await database.end();
}
