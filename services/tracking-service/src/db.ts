import { Pool } from 'pg';

const connectionString = process.env.TRACKING_DB_URL;

if (!connectionString) {
  throw new Error('TRACKING_DB_URL environment variable is required');
}

export const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (error) => {
  console.error('[tracking-service] unexpected PostgreSQL pool error', error);
});
