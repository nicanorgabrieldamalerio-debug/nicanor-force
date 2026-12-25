// Run with: npm run db:setup
// Creates the database if needed, then applies every new file in database/migrations.
// It is safe to run again: migrations that were already applied are skipped.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ quiet: true });

const migrationsDir = path.join(import.meta.dirname, 'migrations');
// Set for an online database, which already exists. On your own computer, leave it out.
const { DATABASE_URL } = process.env;
const databaseName = process.env.PGDATABASE || 'nicanor_force';

async function createDatabaseIfMissing() {
  const client = new pg.Client({ database: 'postgres' });
  await client.connect();
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [databaseName]);
    if (found.rowCount === 0) {
      await client.query(`CREATE DATABASE ${client.escapeIdentifier(databaseName)}`);
      console.log(`Created database "${databaseName}"`);
    }
  } finally {
    await client.end();
  }
}

async function applyMigrations() {
  const client = new pg.Client(DATABASE_URL ? { connectionString: DATABASE_URL } : { database: databaseName });
  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.name));
    const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
      console.log(`Applied ${file}`);
    }
  } finally {
    await client.end();
  }
}

function explain(error) {
  if (error.code === 'ECONNREFUSED') {
    return 'PostgreSQL is not running, or PGHOST / PGPORT in .env is wrong.';
  }
  if (error.code === '28P01') {
    return 'PostgreSQL rejected the login. Check that PGUSER and PGPASSWORD, or DATABASE_URL, are correct.';
  }
  return error.message;
}

try {
  if (!DATABASE_URL && !process.env.PGPASSWORD) {
    throw new Error('No PGPASSWORD found. Copy .env.example to .env in the project folder and set your password.');
  }
  if (!DATABASE_URL) await createDatabaseIfMissing();
  await applyMigrations();
  console.log('Database is ready.');
} catch (error) {
  console.error(`Database setup failed: ${explain(error)}`);
  process.exitCode = 1;
}
