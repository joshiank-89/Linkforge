import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

export function createDatabasePool(variable = 'DATABASE_URL') {
  const connectionString = process.env[variable];
  if (!connectionString) {
    throw new Error(`Set ${variable} to a Postgres connection string.`);
  }

  return new pg.Pool({ connectionString, connectionTimeoutMillis: 10_000 });
}

export async function applyMigrations(database) {
  const directory = new URL('../migrations/', import.meta.url);
  const migrations = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();

  for (const file of migrations) {
    const sql = await readFile(new URL(file, directory), 'utf8');
    await database.query(sql);
  }
}
