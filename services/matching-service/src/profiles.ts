import { currentUser, HttpError } from '@ridefix/service-kit';
import type { Express, Request } from 'express';
import { pool } from './db';

/** Must match the service types Request Service accepts. */
export const PROVIDER_SERVICES = [
  'Roadside Assistance',
  'Book a Garage',
  'Towing Service',
  'Battery Service',
] as const;
export type ProviderService = (typeof PROVIDER_SERVICES)[number];

export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHONE_PATTERN = /^\+?[0-9][0-9 -]{6,18}$/;
const MAX_NAME_LENGTH = 120;
const MAX_ADDRESS_LENGTH = 300;

const PROFILE_COLUMNS = `
  p.provider_id AS "providerId",
  p.business_name AS "businessName",
  p.phone,
  p.address,
  p.services,
  p.approval_status AS "approvalStatus",
  p.approved_at AS "approvedAt",
  p.created_at AS "createdAt",
  p.updated_at AS "updatedAt"`;

export interface ProfileInput {
  businessName: string;
  phone: string;
  address: string | null;
  services: ProviderService[];
}

function requireProviderId(value: unknown): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new HttpError(400, 'invalid_provider_id', 'A valid provider ID UUID is required');
  }
  return value;
}

/** Checks the body of PUT /matching/providers/:providerId/profile. */
export function parseProfileInput(body: unknown): ProfileInput {
  const input = (body ?? {}) as Record<string, unknown>;

  const businessName = typeof input.businessName === 'string' ? input.businessName.trim() : '';
  if (!businessName || businessName.length > MAX_NAME_LENGTH) {
    throw new HttpError(
      400,
      'invalid_business_name',
      `businessName must be 1-${MAX_NAME_LENGTH} characters`,
    );
  }

  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  if (!PHONE_PATTERN.test(phone)) {
    throw new HttpError(
      400,
      'invalid_phone',
      'phone must be a valid phone number, e.g. +94771234567',
    );
  }

  let address: string | null = null;
  if (input.address !== undefined && input.address !== null && input.address !== '') {
    if (typeof input.address !== 'string' || input.address.trim().length > MAX_ADDRESS_LENGTH) {
      throw new HttpError(
        400,
        'invalid_address',
        `address must be at most ${MAX_ADDRESS_LENGTH} characters`,
      );
    }
    address = input.address.trim() || null;
  }

  const services = input.services;
  if (
    !Array.isArray(services) ||
    services.length === 0 ||
    !services.every((service) => PROVIDER_SERVICES.includes(service as ProviderService))
  ) {
    throw new HttpError(
      400,
      'invalid_services',
      `services must be a non-empty list of: ${PROVIDER_SERVICES.join(', ')}`,
    );
  }

  return { businessName, phone, address, services: [...new Set(services as ProviderService[])] };
}

/** Only the provider themself may edit their profile. Needs a token. */
function requireSelf(req: Request, providerId: string) {
  if (!req.user) throw new HttpError(401, 'missing_token', 'Sign in to edit a provider profile');
  if (req.user.role !== 'provider' || req.user.id !== providerId) {
    throw new HttpError(403, 'forbidden', 'You can only edit your own provider profile');
  }
}

function requireAdmin(req: Request) {
  if (!req.user) throw new HttpError(401, 'missing_token', 'Admin sign-in is required');
  if (req.user.role !== 'admin') {
    throw new HttpError(403, 'forbidden_role', 'Only admin accounts can do this');
  }
}

/** Provider profile routes (SP-28): providers edit their own details, admins approve them. */
export function registerProfileRoutes(app: Express) {
  app.use('/matching/providers/:providerId/profile', currentUser);
  app.use('/matching/admin', currentUser);

  app.get('/matching/providers/:providerId/profile', async (req, res) => {
    const providerId = requireProviderId(req.params.providerId);
    const result = await pool.query(
      `SELECT ${PROFILE_COLUMNS} FROM provider_profiles p WHERE p.provider_id = $1`,
      [providerId],
    );
    // A provider who has not filled in their details yet has no profile.
    res.json({ profile: result.rows[0] ?? null });
  });

  // Create or update your own profile. Editing keeps the current approval status.
  app.put('/matching/providers/:providerId/profile', async (req, res) => {
    const providerId = requireProviderId(req.params.providerId);
    requireSelf(req, providerId);
    const input = parseProfileInput(req.body);

    const result = await pool.query(
      `INSERT INTO provider_profiles AS p (provider_id, business_name, phone, address, services)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (provider_id) DO UPDATE SET
         business_name = EXCLUDED.business_name,
         phone = EXCLUDED.phone,
         address = EXCLUDED.address,
         services = EXCLUDED.services,
         updated_at = NOW()
       RETURNING ${PROFILE_COLUMNS}`,
      [providerId, input.businessName, input.phone, input.address, input.services],
    );
    res.json({ profile: result.rows[0] });
  });

  // Admin: all provider profiles with their online status. GET /matching/admin/providers?status=pending
  app.get('/matching/admin/providers', async (req, res) => {
    requireAdmin(req);
    const values: unknown[] = [];
    let where = '';
    if (req.query.status !== undefined) {
      if (!APPROVAL_STATUSES.includes(req.query.status as ApprovalStatus)) {
        throw new HttpError(400, 'invalid_status', 'status must be pending, approved or rejected');
      }
      values.push(req.query.status);
      where = 'WHERE p.approval_status = $1';
    }

    const result = await pool.query(
      `SELECT ${PROFILE_COLUMNS}, COALESCE(a.is_available, FALSE) AS "isAvailable"
       FROM provider_profiles p
       LEFT JOIN provider_availability a ON a.provider_id = p.provider_id
       ${where}
       ORDER BY p.created_at DESC`,
      values,
    );
    res.json({ providers: result.rows });
  });

  // Admin: approve or reject a provider. Body: { status: "approved" | "rejected" | "pending" }.
  app.patch('/matching/admin/providers/:providerId/approval', async (req, res) => {
    requireAdmin(req);
    const providerId = requireProviderId(req.params.providerId);
    const status = (req.body as { status?: unknown } | undefined)?.status;
    if (!APPROVAL_STATUSES.includes(status as ApprovalStatus)) {
      throw new HttpError(400, 'invalid_status', 'status must be pending, approved or rejected');
    }

    const result = await pool.query(
      `UPDATE provider_profiles AS p
       SET approval_status = $2::varchar,
           approved_at = CASE WHEN $2::varchar = 'approved' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE p.provider_id = $1
       RETURNING ${PROFILE_COLUMNS}`,
      [providerId, status],
    );
    const profile = result.rows[0];
    if (!profile) throw new HttpError(404, 'profile_not_found', 'This provider has no profile yet');
    res.json({ profile });
  });
}
