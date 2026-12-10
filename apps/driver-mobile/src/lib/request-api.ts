import { Platform } from 'react-native';
import { config } from '../config';

export type RequestStatus =
  | 'Created'
  | 'Matching'
  | 'Open for bids'
  | 'Awaiting payment'
  | 'Booked'
  | 'On the way'
  | 'In progress'
  | 'Completed'
  | 'Cancelled'
  | 'Expired'
  | 'Disputed';

export interface RideRequest {
  id: string;
  driverId: string;
  providerId: string | null;
  vehicleId: string | null;
  vehicleDescription: string | null;
  serviceType: string;
  problemDescription: string;
  locationLatitude: number;
  locationLongitude: number;
  locationAddress: string | null;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

export type BidStatus = 'Submitted' | 'Accepted' | 'Rejected' | 'Expired' | 'Withdrawn';

export interface Bid {
  id: string;
  requestId: string;
  providerId: string;
  providerName: string;
  priceLkr: number;
  etaMinutes: number;
  distanceKm: number | null;
  note: string | null;
  status: BidStatus;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

/** An error response from the API. `status` lets callers tell a bad login from a network problem. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

let authToken: string | null = null;

/** The signed-in user's token. Sent as `Authorization: Bearer` on every API call until cleared. */
export function setAuthToken(token: string | null) {
  authToken = token;
}

/** The current token, for connections that are not plain API calls (the tracking socket). */
export function getAuthToken(): string | null {
  return authToken;
}

const REQUEST_TIMEOUT_MS = 10_000;
const apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');
const LOOPBACK_URL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i;

export async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  // On a phone, localhost is the phone itself, so the request could never reach the backend.
  if (Platform.OS !== 'web' && LOOPBACK_URL.test(apiBaseUrl)) {
    throw new Error(
      `EXPO_PUBLIC_API_BASE_URL is ${apiBaseUrl}. On a phone, use the LAN IP of the computer running the backend, then restart Expo.`,
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    if (__DEV__) console.warn(`RideFix API not reachable at ${apiBaseUrl}${path}`);
    throw new Error('Can’t connect to RideFix. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new ApiError(
      response.status,
      body.error?.code,
      body.error?.message ?? friendlyStatus(response.status),
    );
  }
  // 204 No Content (e.g. a password change) has no body to read.
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** A message a person can act on, for errors the API did not explain. */
function friendlyStatus(status: number): string {
  if (status === 401) return 'Your session has ended. Please sign in again.';
  if (status === 403) return 'You don’t have access to this.';
  if (status === 404) return 'We couldn’t find that. It may have been removed.';
  if (status >= 500) return 'RideFix is having trouble right now. Please try again in a moment.';
  return 'Something went wrong. Please try again.';
}
