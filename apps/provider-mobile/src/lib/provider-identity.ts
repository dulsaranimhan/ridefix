import { auth } from './auth';

export interface ProviderIdentity {
  id: string;
  name: string;
}

/** The signed-in provider, from the RideFix login. The backend reads the same ID from the token. */
export async function getProvider(): Promise<ProviderIdentity> {
  const user = auth.user();
  if (!user) throw new Error('Please login again.');
  return { id: user.id, name: user.fullName || user.email.split('@')[0] || 'RideFix Provider' };
}
