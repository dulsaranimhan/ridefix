import { getCurrentUser } from './auth-client';

export interface ProviderIdentity {
  id: string;
  name: string;
}

/** The signed-in provider, from the auth-service session. */
export async function getProvider(): Promise<ProviderIdentity> {
  const user = getCurrentUser();
  if (!user) throw new Error('Please login again.');
  const name = user.fullName.trim() || user.email.split('@')[0];
  return { id: user.id, name: name || 'RideFix Provider' };
}
