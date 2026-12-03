import { pool } from './db';
import { findNearbyProviders, type NearbyQuery } from './nearby';

export interface RequestMatch {
  providerId: string;
  distanceKm: number;
}

/**
 * Finds the online providers near a request and remembers them in request_matches.
 * Running it again for the same request only adds providers that were not matched before.
 */
export async function matchRequest(requestId: string, near: NearbyQuery): Promise<RequestMatch[]> {
  const providers = await findNearbyProviders(near);
  if (providers.length === 0) return [];

  await pool.query(
    `INSERT INTO request_matches (request_id, provider_id, distance_km)
     SELECT $1, provider_id, distance_km
       FROM UNNEST($2::uuid[], $3::float8[]) AS m(provider_id, distance_km)
     ON CONFLICT (request_id, provider_id) DO NOTHING`,
    [requestId, providers.map((p) => p.providerId), providers.map((p) => p.distanceKm)],
  );

  return providers.map(({ providerId, distanceKm }) => ({ providerId, distanceKm }));
}

/** Providers matched to a request, nearest first. */
export async function listMatches(requestId: string): Promise<RequestMatch[]> {
  const result = await pool.query<RequestMatch>(
    `SELECT provider_id AS "providerId", distance_km AS "distanceKm"
       FROM request_matches
      WHERE request_id = $1
      ORDER BY distance_km`,
    [requestId],
  );
  return result.rows;
}
