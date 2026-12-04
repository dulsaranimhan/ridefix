import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { config } from '../config';
import { getAuthToken, requestApi } from './request-api';

export interface ProviderLocation {
  lat: number;
  lng: number;
  /** When the provider's phone sent it. */
  at: Date;
}

interface LocationEvent {
  requestId: string;
  lat: number;
  lng: number;
  at: string;
}

interface StoredLocation {
  lat: number;
  lng: number;
  updatedAt: string;
}

/**
 * The provider's live location for one request.
 *
 * 1. Loads the last saved location so the map is not empty (GET /tracking/providers/:id/location).
 * 2. Joins the request's room on the tracking socket and updates on every `location` event.
 */
export function useProviderLocation(requestId: string, providerId: string | null) {
  const [location, setLocation] = useState<ProviderLocation | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (providerId) {
      requestApi<{ location: StoredLocation }>(
        `/tracking/providers/${encodeURIComponent(providerId)}/location`,
      )
        .then(({ location: last }) => {
          if (active) {
            setLocation(
              (now) => now ?? { lat: last.lat, lng: last.lng, at: new Date(last.updatedAt) },
            );
          }
        })
        .catch(() => undefined); // 404 = the provider has not shared a location yet
    }

    const socket = io(config.apiBaseUrl, {
      path: '/tracking/socket.io',
      transports: ['websocket'],
      auth: { token: getAuthToken() },
    });
    socket.on('connect', () => {
      setError(null);
      // Join again after every reconnect: the server forgets rooms when a socket drops.
      socket.emit('track:join', { requestId });
    });
    socket.on('connect_error', (e) => {
      if (active) setError(`Live tracking is reconnecting (${e.message})`);
    });
    socket.on('location', (update: LocationEvent) => {
      if (active && update.requestId === requestId) {
        setLocation({ lat: update.lat, lng: update.lng, at: new Date(update.at) });
      }
    });

    return () => {
      active = false;
      socket.close();
    };
  }, [requestId, providerId]);

  return { location, error };
}

/** Straight-line distance in km (haversine). Good enough for "about 2.3 km away". */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
