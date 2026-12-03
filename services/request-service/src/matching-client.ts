// Matching owns provider locations, so Request Service asks it over HTTP who is near a request.
const TIMEOUT_MS = 3_000;

function baseUrl() {
  return (process.env.MATCHING_SERVICE_URL ?? 'http://localhost:4002').replace(/\/+$/, '');
}

/**
 * Asks Matching to match nearby providers to a new request.
 * Returns how many providers were matched, or null if Matching could not be reached. A failure
 * here never stops the driver's request from being created; it is only logged.
 */
export async function matchNearbyProviders(
  requestId: string,
  lat: number,
  lng: number,
): Promise<number | null> {
  try {
    const response = await fetch(
      `${baseUrl()}/matching/requests/${encodeURIComponent(requestId)}/matches`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok) throw new Error(`Matching returned HTTP ${response.status}`);
    const body = (await response.json()) as { matches: unknown[] };
    return body.matches.length;
  } catch (error) {
    console.error(`[request-service] could not match providers for request ${requestId}`, error);
    return null;
  }
}
