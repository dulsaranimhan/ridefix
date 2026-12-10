const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** What a provider's phone sends on `location:update`. */
export interface LocationInput {
  /** The job the provider is driving to. Left out while they are only online, waiting for work. */
  requestId?: string;
  lat: number;
  lng: number;
  /** Direction of travel in degrees (0 = north), if the phone knows it. */
  heading?: number;
  /** Speed in metres per second, if the phone knows it. */
  speed?: number;
}

/** What the driver's phone receives on `location`. */
export interface LocationUpdate extends LocationInput {
  providerId: string;
  /** Server time the update was received, ISO 8601. */
  at: string;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/** Returns the location if every field is valid, or an error code saying which field is wrong. */
export function parseLocation(
  input: unknown,
): { ok: true; value: LocationInput } | { ok: false; error: string } {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'invalid_payload' };
  const { requestId, lat, lng, heading, speed } = input as Record<string, unknown>;

  if (requestId !== undefined && requestId !== null && !isUuid(requestId)) {
    return { ok: false, error: 'invalid_request_id' };
  }
  if (!inRange(lat, -90, 90)) return { ok: false, error: 'invalid_lat' };
  if (!inRange(lng, -180, 180)) return { ok: false, error: 'invalid_lng' };
  if (heading !== undefined && !inRange(heading, 0, 360))
    return { ok: false, error: 'invalid_heading' };
  if (speed !== undefined && !inRange(speed, 0, 100)) return { ok: false, error: 'invalid_speed' };

  return {
    ok: true,
    value: { requestId: isUuid(requestId) ? requestId : undefined, lat, lng, heading, speed },
  };
}
