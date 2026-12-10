import { useCallback, useEffect, useState } from 'react';
import { requestApi } from './request-api';

/** Must match the service types drivers can request (Matching Service checks this too). */
export const PROVIDER_SERVICES = [
  'Roadside Assistance',
  'Book a Garage',
  'Towing Service',
  'Battery Service',
] as const;
export type ProviderService = (typeof PROVIDER_SERVICES)[number];

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

/** A garage or service provider's business details, as Matching Service stores them. */
export interface BusinessProfile {
  providerId: string;
  businessName: string;
  phone: string;
  address: string | null;
  services: ProviderService[];
  approvalStatus: ApprovalStatus;
  approvedAt: string | null;
}

export interface BusinessProfileInput {
  businessName: string;
  phone: string;
  address: string;
  services: ProviderService[];
}

export const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  pending: 'Waiting for admin approval',
  approved: 'Approved by RideFix',
  rejected: 'Not approved. Check your details and save again.',
};

export async function fetchBusinessProfile(providerId: string): Promise<BusinessProfile | null> {
  const { profile } = await requestApi<{ profile: BusinessProfile | null }>(
    `/matching/providers/${encodeURIComponent(providerId)}/profile`,
  );
  return profile;
}

export async function saveBusinessProfile(
  providerId: string,
  input: BusinessProfileInput,
): Promise<BusinessProfile> {
  const { profile } = await requestApi<{ profile: BusinessProfile }>(
    `/matching/providers/${encodeURIComponent(providerId)}/profile`,
    {
      method: 'PUT',
      body: JSON.stringify({ ...input, address: input.address.trim() || null }),
    },
  );
  return profile;
}

/** The signed-in provider's business profile. `profile` is null when none was saved yet. */
export function useBusinessProfile(providerId: string | undefined) {
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!providerId) return;
    try {
      setProfile(await fetchBusinessProfile(providerId));
    } catch {
      // Keep what we had; the profile card just shows the last known state.
    } finally {
      setLoaded(true);
    }
  }, [providerId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { profile, loaded, reload, setProfile };
}
