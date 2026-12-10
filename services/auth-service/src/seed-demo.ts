/**
 * Creates one demo driver and one demo provider account for local demos, like seed-admin does for
 * the admin. Run after auth-service has started once (it creates the table):
 *   pnpm --filter auth-service seed:demo
 * Reads DEMO_DRIVER_EMAIL, DEMO_DRIVER_PASSWORD, DEMO_PROVIDER_EMAIL and DEMO_PROVIDER_PASSWORD
 * (and the optional DEMO_DRIVER_NAME, DEMO_PROVIDER_NAME) from the root .env.
 * Skips an account whose email already exists. Never use these accounts in production.
 */
import bcrypt from 'bcryptjs';
import { pool } from './db';

type DemoRole = 'driver' | 'provider';

const DEFAULT_NAMES: Record<DemoRole, string> = {
  driver: 'Demo Driver',
  provider: 'Demo Provider',
};

async function seed(role: DemoRole) {
  const prefix = `DEMO_${role.toUpperCase()}`;
  const email = process.env[`${prefix}_EMAIL`]?.trim().toLowerCase();
  const password = process.env[`${prefix}_PASSWORD`];
  const fullName = process.env[`${prefix}_NAME`]?.trim() || DEFAULT_NAMES[role];

  // The same rule as POST /auth/register.
  if (!email || !password || password.length < 8) {
    throw new Error(`Set ${prefix}_EMAIL and ${prefix}_PASSWORD (at least 8 characters)`);
  }

  const result = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [email, await bcrypt.hash(password, 10), fullName, role],
  );
  console.log(
    result.rowCount ? `Demo ${role} created: ${email}` : `Account already exists: ${email}`,
  );
}

async function main() {
  await seed('driver');
  await seed('provider');
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => void pool.end());
