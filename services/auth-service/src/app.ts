import bcrypt from 'bcryptjs';
import { createServiceApp, HttpError } from '@ridefix/service-kit';
import type { Request } from 'express';
import { pool } from './db';
import { isUserRole, signToken, verifyToken, type UserRole } from './tokens';

export const SERVICE_NAME = 'auth-service';

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
/** bcrypt only uses the first 72 bytes of a password, so longer ones are refused. */
const MAX_PASSWORD_BYTES = 72;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 120;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Digits with an optional leading +, spaces or dashes allowed, e.g. +94 77 123 4567. */
const PHONE_PATTERN = /^\+?[0-9][0-9 -]{6,18}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USER_STATUSES = ['active', 'blocked'] as const;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
/** Admins are created with the seed script, never through the public register endpoint. */
const SELF_REGISTER_ROLES: UserRole[] = ['driver', 'provider'];
const UNIQUE_VIOLATION = '23505';

const USER_COLUMNS = `
  id,
  email,
  full_name AS "fullName",
  phone,
  role,
  status,
  created_at AS "createdAt"`;

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  status: 'active' | 'blocked';
  createdAt: string;
}

/** Compared against when the email is unknown, so both failures take about the same time. */
let dummyHash: string | undefined;
async function compareWithDummy(password: string) {
  dummyHash ??= await bcrypt.hash('ridefix-timing-guard', BCRYPT_ROUNDS);
  await bcrypt.compare(password, dummyHash);
}

function readEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new HttpError(400, 'invalid_email', 'A valid email address is required');
  }
  return email;
}

function readNewPassword(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length < MIN_PASSWORD_LENGTH ||
    Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES
  ) {
    throw new HttpError(
      400,
      'invalid_password',
      `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_BYTES} characters`,
    );
  }
  return value;
}

function readFullName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > MAX_NAME_LENGTH) {
    throw new HttpError(
      400,
      'invalid_full_name',
      `fullName must be 1-${MAX_NAME_LENGTH} characters`,
    );
  }
  return name;
}

function readRegisterRole(value: unknown): UserRole {
  if (!SELF_REGISTER_ROLES.includes(value as UserRole)) {
    throw new HttpError(400, 'invalid_role', 'role must be driver or provider');
  }
  return value as UserRole;
}

/** null or "" clears the phone number. */
function readPhone(value: unknown): string | null {
  if (value === null || value === '') return null;
  const phone = typeof value === 'string' ? value.trim() : '';
  if (!PHONE_PATTERN.test(phone)) {
    throw new HttpError(
      400,
      'invalid_phone',
      'phone must be a valid phone number, e.g. +94771234567',
    );
  }
  return phone;
}

function readUserStatus(value: unknown): PublicUser['status'] {
  if (!USER_STATUSES.includes(value as PublicUser['status'])) {
    throw new HttpError(400, 'invalid_status', 'status must be active or blocked');
  }
  return value as PublicUser['status'];
}

function readPageSize(value: unknown): number {
  if (value === undefined) return DEFAULT_PAGE_SIZE;
  const size = typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new HttpError(
      400,
      'invalid_limit',
      `limit must be a whole number from 1 to ${MAX_PAGE_SIZE}`,
    );
  }
  return size;
}

function requireActive(user: PublicUser) {
  if (user.status !== 'active') {
    throw new HttpError(403, 'account_blocked', 'This account is blocked');
  }
}

function bearerToken(req: Request): string {
  const match = /^Bearer (.+)$/.exec(req.header('authorization') ?? '');
  if (!match?.[1]) {
    throw new HttpError(401, 'missing_token', 'Authorization: Bearer <token> is required');
  }
  return match[1];
}

/** The signed-in, active user. Blocked users are refused even while their token is still valid. */
async function signedInUser(req: Request): Promise<PublicUser> {
  const claims = verifyToken(bearerToken(req));
  if (!claims) throw new HttpError(401, 'invalid_token', 'Token is invalid or expired');

  const result = await pool.query<PublicUser>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [
    claims.sub,
  ]);
  const user = result.rows[0];
  if (!user) throw new HttpError(401, 'invalid_token', 'Token is invalid or expired');
  requireActive(user);
  return user;
}

async function signedInAdmin(req: Request): Promise<PublicUser> {
  const user = await signedInUser(req);
  if (user.role !== 'admin') {
    throw new HttpError(403, 'forbidden_role', 'Only admin accounts can do this');
  }
  return user;
}

export function buildApp() {
  return createServiceApp({ name: SERVICE_NAME }, (app) => {
    app.post('/auth/register', async (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const email = readEmail(body.email);
      const password = readNewPassword(body.password);
      const fullName = readFullName(body.fullName);
      const role = readRegisterRole(body.role);
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

      let user: PublicUser;
      try {
        const result = await pool.query<PublicUser>(
          `INSERT INTO users (email, password_hash, full_name, role)
           VALUES ($1, $2, $3, $4)
           RETURNING ${USER_COLUMNS}`,
          [email, passwordHash, fullName, role],
        );
        user = result.rows[0] as PublicUser;
      } catch (error) {
        if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
          throw new HttpError(409, 'email_taken', 'An account with this email already exists');
        }
        throw error;
      }

      res.status(201).json({ token: signToken(user), user });
    });

    app.post('/auth/login', async (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.email !== 'string' || typeof body.password !== 'string') {
        throw new HttpError(400, 'invalid_body', 'email and password are required');
      }
      const email = body.email.trim().toLowerCase();

      const result = await pool.query<PublicUser & { passwordHash: string }>(
        `SELECT ${USER_COLUMNS}, password_hash AS "passwordHash" FROM users WHERE email = $1`,
        [email],
      );
      const found = result.rows[0];
      if (!found) {
        await compareWithDummy(body.password);
        throw new HttpError(401, 'invalid_credentials', 'Email or password is incorrect');
      }
      if (!(await bcrypt.compare(body.password, found.passwordHash))) {
        throw new HttpError(401, 'invalid_credentials', 'Email or password is incorrect');
      }

      const { passwordHash: _passwordHash, ...user } = found;
      requireActive(user);
      res.json({ token: signToken(user), user });
    });

    app.get('/auth/me', async (req, res) => {
      res.json({ user: await signedInUser(req) });
    });

    // Edit your own profile. Body: { fullName?, phone? } (phone null or "" clears it).
    app.patch('/auth/me', async (req, res) => {
      const user = await signedInUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const fullName = body.fullName === undefined ? user.fullName : readFullName(body.fullName);
      const phone = body.phone === undefined ? user.phone : readPhone(body.phone);

      const result = await pool.query<PublicUser>(
        `UPDATE users SET full_name = $2, phone = $3 WHERE id = $1 RETURNING ${USER_COLUMNS}`,
        [user.id, fullName, phone],
      );
      res.json({ user: result.rows[0] });
    });

    // Change your own password. Body: { currentPassword, newPassword }.
    app.post('/auth/me/password', async (req, res) => {
      const user = await signedInUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.currentPassword !== 'string') {
        throw new HttpError(400, 'invalid_body', 'currentPassword is required');
      }
      const newPassword = readNewPassword(body.newPassword);

      const found = await pool.query<{ passwordHash: string }>(
        'SELECT password_hash AS "passwordHash" FROM users WHERE id = $1',
        [user.id],
      );
      const currentHash = found.rows[0]?.passwordHash;
      if (!currentHash || !(await bcrypt.compare(body.currentPassword, currentHash))) {
        throw new HttpError(401, 'invalid_credentials', 'Current password is incorrect');
      }

      await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        user.id,
        await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
      ]);
      res.status(204).end();
    });

    // Admin: list users, newest first. GET /auth/admin/users?role=provider&status=blocked&q=kasun&limit=50
    app.get('/auth/admin/users', async (req, res) => {
      await signedInAdmin(req);
      const filters: string[] = [];
      const values: unknown[] = [];

      if (req.query.role !== undefined) {
        if (!isUserRole(req.query.role)) {
          throw new HttpError(400, 'invalid_role', 'role must be driver, provider or admin');
        }
        values.push(req.query.role);
        filters.push(`role = $${values.length}`);
      }
      if (req.query.status !== undefined) {
        values.push(readUserStatus(req.query.status));
        filters.push(`status = $${values.length}`);
      }
      if (typeof req.query.q === 'string' && req.query.q.trim()) {
        values.push(`%${req.query.q.trim()}%`);
        filters.push(`(email ILIKE $${values.length} OR full_name ILIKE $${values.length})`);
      }
      values.push(readPageSize(req.query.limit));

      const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
      const result = await pool.query<PublicUser>(
        `SELECT ${USER_COLUMNS} FROM users ${where} ORDER BY created_at DESC LIMIT $${values.length}`,
        values,
      );
      res.json({ users: result.rows });
    });

    // Admin: block or unblock a driver or provider. Body: { status: "blocked" | "active" }.
    // A blocked user cannot log in, and /auth/me refuses them, so the apps sign them out.
    app.patch('/auth/admin/users/:id/status', async (req, res) => {
      const admin = await signedInAdmin(req);
      const userId = req.params.id;
      if (typeof userId !== 'string' || !UUID_PATTERN.test(userId)) {
        throw new HttpError(400, 'invalid_user_id', 'A valid user ID UUID is required');
      }
      const status = readUserStatus((req.body as { status?: unknown } | undefined)?.status);
      if (userId === admin.id) {
        throw new HttpError(400, 'cannot_change_self', 'You cannot block your own account');
      }

      const result = await pool.query<PublicUser>(
        `UPDATE users SET status = $2 WHERE id = $1 AND role <> 'admin' RETURNING ${USER_COLUMNS}`,
        [userId, status],
      );
      const user = result.rows[0];
      if (!user) throw new HttpError(404, 'user_not_found', 'No driver or provider with this ID');
      res.json({ user });
    });
  });
}
