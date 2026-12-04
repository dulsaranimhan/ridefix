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

const ratingCache = new Map<string, ProviderRating>();

/** A provider's average rating and review count. Cached for the session; null while loading. */
export function useProviderRating(providerId: string | null | undefined): ProviderRating | null {
  const [rating, setRating] = useState<ProviderRating | null>(
    providerId ? (ratingCache.get(providerId) ?? null) : null,
  );
  useEffect(() => {
    if (!providerId) return;
    let active = true;
    requestApi<ProviderRating>(`/requests/providers/${encodeURIComponent(providerId)}/rating`)
      .then((result) => {
        ratingCache.set(providerId, result);
        if (active) setRating(result);
      })
      .catch(() => undefined);
    return () => {
      active = false;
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

export async function submitReview(
  requestId: string,
  rating: number,
  comment: string,
): Promise<Review> {
  const { review } = await requestApi<{ review: Review }>(
    `/requests/${encodeURIComponent(requestId)}/review`,
    { method: 'POST', body: JSON.stringify({ rating, comment: comment.trim() || undefined }) },
  );
  return review;
}

export async function listPhotos(requestId: string): Promise<RequestPhoto[]> {
  const { photos } = await requestApi<{ photos: RequestPhoto[] }>(
    `/requests/${encodeURIComponent(requestId)}/photos`,
  );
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

/** Uploads one photo (a local file from the image picker) to a request. */
export async function uploadPhoto(requestId: string, localUri: string, mimeType = 'image/jpeg') {
  const file = await fetch(localUri);
  const body = await file.blob();
  const token = getAuthToken();
  const response = await fetch(
    `${apiBaseUrl}/requests/${encodeURIComponent(requestId)}/photos`,
    {
      method: 'POST',
      headers: {
        'Content-Type': mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body,
    },
  );
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(error.error?.message ?? `Photo upload failed (${response.status})`);
  }
}

/** Loads a request's photos, refreshing when the request changes. */
export function useRequestPhotos(requestId: string | null | undefined): RequestPhoto[] {
  const [photos, setPhotos] = useState<RequestPhoto[]>([]);
  useEffect(() => {
    if (!requestId) return;
    let active = true;
    listPhotos(requestId)
      .then((result) => active && setPhotos(result))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [requestId]);
  return photos;
}
