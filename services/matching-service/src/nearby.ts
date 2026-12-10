import { HttpError } from '@ridefix/service-kit';
import { pool } from './db';

export const DEFAULT_RADIUS_KM = 5;
export const MAX_RADIUS_KM = 50;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
/** A location older than this is treated as unknown (the provider closed the app or lost signal). */
export const FRESH_MINUTES = 10;

export interface NearbyQuery {
  lat: number;
  lng: number;
  radiusKm: number;
  limit: number;
}

export interface NearbyProvider {
  providerId: string;
  lat: number;
  lng: number;
  distanceKm: number;
  locationUpdatedAt: string;
}

function numberParam(value: unknown): number {
  return typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
}

/** Reads ?lat&lng&radiusKm&limit, filling defaults and refusing anything out of range. */
export function parseNearbyQuery(query: Record<string, unknown>): NearbyQuery {
  const lat = numberParam(query.lat);
  const lng = numberParam(query.lng);
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new HttpError(400, 'invalid_coordinates', 'Provide valid lat and lng values');
  }

  const radiusKm = query.radiusKm === undefined ? DEFAULT_RADIUS_KM : numberParam(query.radiusKm);
  if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) {
    throw new HttpError(
      400,
      'invalid_radius',
      `radiusKm must be more than 0 and at most ${MAX_RADIUS_KM}`,
    );
  }

  const limit = query.limit === undefined ? DEFAULT_LIMIT : numberParam(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new HttpError(
      400,
      'invalid_limit',
      `limit must be a whole number from 1 to ${MAX_LIMIT}`,
    );
  }

  return { lat, lng, radiusKm, limit };
}

/**
 * Online providers within radiusKm of a point, nearest first.
 *
 * Joins Matching's provider_availability (are they online?) with Tracking's provider_locations
 * (where are they?). Both live in the one shared database, and Matching only reads Tracking's table.
 * ST_DWithin uses the GiST index on location, so far-away rows are skipped without measuring them.
 */
export async function findNearbyProviders(q: NearbyQuery): Promise<NearbyProvider[]> {
  const result = await pool.query<NearbyProvider>(
    `WITH origin AS (
       SELECT ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography AS point
     )
     SELECT a.provider_id AS "providerId",
            ST_Y(l.location::geometry) AS lat,
            ST_X(l.location::geometry) AS lng,
            ROUND((ST_Distance(l.location, origin.point) / 1000)::numeric, 2)::float8 AS "distanceKm",
            l.updated_at AS "locationUpdatedAt"
       FROM provider_availability a
       JOIN provider_locations l ON l.provider_id = a.provider_id
       CROSS JOIN origin
      WHERE a.is_available
        AND l.updated_at > NOW() - make_interval(mins => $5)
        AND ST_DWithin(l.location, origin.point, $3)
      ORDER BY ST_Distance(l.location, origin.point)
      LIMIT $4`,
    [q.lat, q.lng, q.radiusKm * 1000, q.limit, FRESH_MINUTES],
  );
  return result.rows;
}
