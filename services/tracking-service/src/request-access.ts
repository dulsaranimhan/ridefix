import type { CurrentUser } from '@ridefix/service-kit';

const TIMEOUT_MS = 3_000;

function baseUrl() {
  return (process.env.REQUEST_SERVICE_URL ?? 'http://localhost:4001').replace(/\/+$/, '');
}

/**
 * May this user watch the live location of this request? Only its driver, its assigned provider
 * and admins may. Request Service owns requests, so we ask it over HTTP.
 */
export async function canWatchRequest(
  user: CurrentUser,
  requestId: string,
  token?: string,
): Promise<boolean> {
  if (user.role === 'admin') return true;
  try {
    const response = await fetch(`${baseUrl()}/requests/${encodeURIComponent(requestId)}`, {
      headers: token
        ? { Authorization: `Bearer ${token}` }
        : { 'X-User-Id': user.id, 'X-User-Role': user.role },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return false;
    const { request } = (await response.json()) as {
      request: { driverId: string; providerId: string | null };
    };
    return request.driverId === user.id || request.providerId === user.id;
  } catch {
    return false;
  }
}
