import express, { type Express, type Request, type Response } from 'express';
import { HttpError } from '@ridefix/service-kit';
import { pool } from './db';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHOTO_TYPES = ['image/jpeg', 'image/png'];
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
export const MAX_PHOTOS_PER_REQUEST = 3;
const MAX_COMMENT_LENGTH = 500;

function requireUuid(value: unknown, code: string, label: string): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new HttpError(400, code, `A valid ${label} UUID is required`);
  }
  return value;
}

/** Photos and reviews need a signed-in user, even while AUTH_TRANSITION lets other routes skip it. */
function signedInUser(req: Request) {
  if (!req.user) throw new HttpError(401, 'unauthorized', 'Sign in to do this');
  return req.user;
}

interface RequestOwners {
  driverId: string;
  providerId: string | null;
  status: string;
}

async function loadRequest(id: string): Promise<RequestOwners> {
  const result = await pool.query<RequestOwners>(
    `SELECT driver_id AS "driverId", provider_id AS "providerId", status FROM requests WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) throw new HttpError(404, 'request_not_found', 'Request not found');
  return row;
}

/**
 * Who may see a request's photos: its driver, its assigned provider, a provider it was matched to
 * (so they can look before bidding), or an admin.
 */
async function assertCanView(req: Request, requestId: string, request: RequestOwners) {
  const user = signedInUser(req);
  if (user.role === 'admin' || user.id === request.driverId || user.id === request.providerId)
    return;
  if (user.role === 'provider') {
    const matched = await pool.query(
      'SELECT 1 FROM request_matches WHERE request_id = $1 AND provider_id = $2',
      [requestId, user.id],
    );
    if (matched.rows.length > 0) return;
  }
  throw new HttpError(403, 'forbidden_request', 'You cannot see this request');
}

/** Photo upload and driver reviews. Mounted after `currentUser`, so `req.user` is set from the token. */
export function registerExtras(app: Express) {
  app.post(
    '/requests/:id/photos',
    express.raw({ type: PHOTO_TYPES, limit: MAX_PHOTO_BYTES }),
    async (req: Request, res: Response) => {
      const user = signedInUser(req);
      const id = requireUuid(req.params.id, 'invalid_request_id', 'request ID');
      const contentType = (req.headers['content-type'] ?? '').split(';')[0]?.trim() ?? '';
      if (
        !PHOTO_TYPES.includes(contentType) ||
        !Buffer.isBuffer(req.body) ||
        req.body.length === 0
      ) {
        throw new HttpError(400, 'invalid_photo', 'Send a JPEG or PNG image');
      }
      const request = await loadRequest(id);
      if (request.driverId !== user.id) {
        throw new HttpError(
          403,
          'not_request_owner',
          'Only the driver who made the request can add photos',
        );
      }
      const count = await pool.query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM request_photos WHERE request_id = $1',
        [id],
      );
      if ((count.rows[0]?.count ?? 0) >= MAX_PHOTOS_PER_REQUEST) {
        throw new HttpError(
          409,
          'too_many_photos',
          `A request can have up to ${MAX_PHOTOS_PER_REQUEST} photos`,
        );
      }
      const result = await pool.query(
        `INSERT INTO request_photos (request_id, content_type, data)
         VALUES ($1, $2, $3)
         RETURNING id, created_at AS "createdAt"`,
        [id, contentType, req.body],
      );
      res.status(201).json({ photo: result.rows[0] });
    },
  );

  app.get('/requests/:id/photos', async (req: Request, res: Response) => {
    const id = requireUuid(req.params.id, 'invalid_request_id', 'request ID');
    await assertCanView(req, id, await loadRequest(id));
    const result = await pool.query(
      `SELECT id, created_at AS "createdAt" FROM request_photos
       WHERE request_id = $1 ORDER BY created_at`,
      [id],
    );
    res.json({ photos: result.rows });
  });

  app.get('/requests/:id/photos/:photoId', async (req: Request, res: Response) => {
    const id = requireUuid(req.params.id, 'invalid_request_id', 'request ID');
    const photoId = requireUuid(req.params.photoId, 'invalid_photo_id', 'photo ID');
    await assertCanView(req, id, await loadRequest(id));
    const result = await pool.query<{ contentType: string; data: Buffer }>(
      `SELECT content_type AS "contentType", data FROM request_photos WHERE id = $1 AND request_id = $2`,
      [photoId, id],
    );
    const photo = result.rows[0];
    if (!photo) throw new HttpError(404, 'photo_not_found', 'Photo not found');
    res.setHeader('Content-Type', photo.contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(photo.data);
  });

  app.post('/requests/:id/review', async (req: Request, res: Response) => {
    const user = signedInUser(req);
    const id = requireUuid(req.params.id, 'invalid_request_id', 'request ID');
    const { rating, comment } = (req.body ?? {}) as { rating?: unknown; comment?: unknown };
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new HttpError(400, 'invalid_rating', 'rating must be a whole number from 1 to 5');
    }
    if (
      comment !== undefined &&
      comment !== null &&
      (typeof comment !== 'string' || comment.length > MAX_COMMENT_LENGTH)
    ) {
      throw new HttpError(
        400,
        'invalid_comment',
        `comment must be up to ${MAX_COMMENT_LENGTH} characters`,
      );
    }
    const request = await loadRequest(id);
    if (request.driverId !== user.id) {
      throw new HttpError(
        403,
        'not_request_owner',
        'Only the driver who made the request can review it',
      );
    }
    if (request.status !== 'Completed' || !request.providerId) {
      throw new HttpError(
        409,
        'request_not_completed',
        'You can review a provider after the service is completed',
      );
    }
    const text = typeof comment === 'string' && comment.trim() ? comment.trim() : null;
    const result = await pool.query(
      `INSERT INTO request_reviews (request_id, driver_id, provider_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (request_id) DO NOTHING
       RETURNING request_id AS "requestId", provider_id AS "providerId", rating, comment, created_at AS "createdAt"`,
      [id, user.id, request.providerId, rating, text],
    );
    if (result.rows.length === 0) {
      throw new HttpError(409, 'already_reviewed', 'You have already reviewed this service');
    }
    res.status(201).json({ review: result.rows[0] });
  });

  app.get('/requests/:id/review', async (req: Request, res: Response) => {
    const id = requireUuid(req.params.id, 'invalid_request_id', 'request ID');
    await assertCanView(req, id, await loadRequest(id));
    const result = await pool.query(
      `SELECT request_id AS "requestId", provider_id AS "providerId", rating, comment, created_at AS "createdAt"
       FROM request_reviews WHERE request_id = $1`,
      [id],
    );
    res.json({ review: result.rows[0] ?? null });
  });

  // A provider's average rating, shown on bids, the booked provider card and the provider's profile.
  app.get('/requests/providers/:providerId/rating', async (req: Request, res: Response) => {
    signedInUser(req);
    const providerId = requireUuid(req.params.providerId, 'invalid_provider_id', 'provider ID');
    const result = await pool.query<{
      average: number | null;
      count: number;
      completedJobs: number;
    }>(
      `SELECT
         (SELECT ROUND(AVG(rating)::numeric, 1)::float8 FROM request_reviews WHERE provider_id = $1) AS average,
         (SELECT COUNT(*)::int FROM request_reviews WHERE provider_id = $1) AS count,
         (SELECT COUNT(*)::int FROM requests WHERE provider_id = $1 AND status = 'Completed') AS "completedJobs"`,
      [providerId],
    );
    res.json({ providerId, ...result.rows[0] });
  });
}
