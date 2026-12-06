import { useEffect, useState } from 'react';
import { config } from '../config';
import { getAuthToken, requestApi } from './request-api';

const apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');

export interface ProviderRating {
  average: number | null;
  count: number;
  completedJobs: number;
}

export interface Review {
  requestId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface RequestPhoto {
  id: string;
  createdAt: string;
}

/** This provider's average rating, review count and completed jobs. Reloads every minute. */
export function useProviderRating(providerId: string | null | undefined): ProviderRating | null {
  const [rating, setRating] = useState<ProviderRating | null>(null);
  useEffect(() => {
    if (!providerId) return;
    let active = true;
    const load = () =>
      requestApi<ProviderRating>(`/requests/providers/${encodeURIComponent(providerId)}/rating`)
        .then((result) => active && setRating(result))
        .catch(() => undefined);
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [providerId]);
  return rating;
}

export async function getReview(requestId: string): Promise<Review | null> {
  const { review } = await requestApi<{ review: Review | null }>(
    `/requests/${encodeURIComponent(requestId)}/review`,
  );
  return review;
}

/** A request's photos, as the driver took them. Empty while loading or if there are none. */
export function useRequestPhotos(requestId: string | null | undefined): RequestPhoto[] {
  const [photos, setPhotos] = useState<RequestPhoto[]>([]);
  useEffect(() => {
    setPhotos([]);
    if (!requestId) return;
    let active = true;
    requestApi<{ photos: RequestPhoto[] }>(`/requests/${encodeURIComponent(requestId)}/photos`)
      .then((result) => active && setPhotos(result.photos))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [requestId]);
  return photos;
}

/** An <Image> source for a request photo, with the login token the API needs. */
export function photoSource(requestId: string, photoId: string) {
  const token = getAuthToken();
  return {
    uri: `${apiBaseUrl}/requests/${encodeURIComponent(requestId)}/photos/${encodeURIComponent(photoId)}`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  };
}

export function stars(rating: number): string {
  const full = Math.round(rating);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}
