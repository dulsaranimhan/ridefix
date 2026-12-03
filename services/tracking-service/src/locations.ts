import { pool } from './db';
import type { LocationUpdate } from './location';

export interface StoredLocation {
  providerId: string;
  requestId: string | null;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updatedAt: string;
}

/**
 * Saves a provider's newest location, replacing the old one.
 * Note the order: PostGIS points are (longitude, latitude), the opposite of how we usually say it.
 */
export async function saveLocation(update: LocationUpdate): Promise<void> {
  await pool.query(
    `INSERT INTO provider_locations (provider_id, request_id, location, heading, speed, updated_at)
     VALUES ($1, $2, ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography, $5, $6, $7)
     ON CONFLICT (provider_id) DO UPDATE SET
       request_id = EXCLUDED.request_id,
       location = EXCLUDED.location,
       heading = EXCLUDED.heading,
       speed = EXCLUDED.speed,
       updated_at = EXCLUDED.updated_at`,
    [
      update.providerId,
      update.requestId ?? null,
      update.lat,
      update.lng,
      update.heading ?? null,
      update.speed ?? null,
      update.at,
    ],
  );
}

/** The provider's last saved location, or null if they never sent one. */
export async function findLocation(providerId: string): Promise<StoredLocation | null> {
  const result = await pool.query<StoredLocation>(
    `SELECT provider_id AS "providerId",
            request_id AS "requestId",
            ST_Y(location::geometry) AS lat,
            ST_X(location::geometry) AS lng,
            heading,
            speed,
            updated_at AS "updatedAt"
       FROM provider_locations
      WHERE provider_id = $1`,
    [providerId],
  );
  return result.rows[0] ?? null;
}
