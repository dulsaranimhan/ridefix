import { requestApi } from './request-api';
import type { Point } from './location-share';

/** Average driving speed used for the arrival estimate. Traffic and delays are not counted. */
export const AVERAGE_SPEED_KMH = 30;

/** Roads are rarely straight: used only when the road route cannot be fetched. */
const ROAD_FACTOR = 1.3;

export interface TripEstimate {
  distanceKm: number;
  etaMinutes: number;
  /** "road" when the distance follows the roads, "straight" when it is estimated from a line. */
  basis: 'road' | 'straight';
}

/** Straight-line distance between two points on the earth, in km. */
export function straightLineKm(from: Point, to: Point): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Whole minutes to drive `distanceKm` at the average speed, at least 1. */
export function minutesFor(distanceKm: number): number {
  return Math.max(1, Math.ceil((distanceKm / AVERAGE_SPEED_KMH) * 60));
}

/**
 * Distance and arrival time from the provider to the driver: the road distance from Matching's
 * route, divided by the average speed. Falls back to the straight line times ROAD_FACTOR.
 */
export async function estimateTrip(from: Point, to: Point): Promise<TripEstimate> {
  try {
    const query = new URLSearchParams({
      fromLat: String(from.lat),
      fromLng: String(from.lng),
      toLat: String(to.lat),
      toLng: String(to.lng),
    });
    const route = await requestApi<{ distanceMeters: number }>(`/matching/route?${query}`);
    if (Number.isFinite(route.distanceMeters)) {
      const distanceKm = route.distanceMeters / 1000;
      return { distanceKm, etaMinutes: minutesFor(distanceKm), basis: 'road' };
    }
  } catch {
    // The route service is optional; the straight line still gives a fair estimate.
  }
  const distanceKm = straightLineKm(from, to) * ROAD_FACTOR;
  return { distanceKm, etaMinutes: minutesFor(distanceKm), basis: 'straight' };
}
