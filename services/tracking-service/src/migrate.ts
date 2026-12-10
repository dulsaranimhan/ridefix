import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pool } from './db';

/** Runs every migrations/*.sql file once, in name order, and remembers which ones ran. */
export async function applyMigrations(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tracking_schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const migrationsDir = resolve(__dirname, '../migrations');
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();

  for (const filename of files) {
    const existing = await pool.query(
      'SELECT 1 FROM tracking_schema_migrations WHERE filename = $1',
      [filename],
    );
    if (existing.rowCount) continue;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(await readFile(resolve(migrationsDir, filename), 'utf8'));
      await client.query('INSERT INTO tracking_schema_migrations (filename) VALUES ($1)', [
        filename,
      ]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
