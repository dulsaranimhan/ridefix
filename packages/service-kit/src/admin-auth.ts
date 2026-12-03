import { createClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';

type TokenClaims = { sub?: string; app_metadata?: { role?: unknown } };

let cachedClient: ReturnType<typeof createClient> | null = null;
let cachedUrl = '';
let cachedKey = '';

function getAuthClient() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '') ?? '';
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
  if (!url || !key) return null;
  if (!cachedClient || cachedUrl !== url || cachedKey !== key) {
    cachedUrl = url;
    cachedKey = key;
    cachedClient = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  }
  return cachedClient;
}

/** Verifies the Supabase access token and requires a server-assigned admin app_metadata role. */
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authorization = req.header('authorization') ?? '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) {
    res.status(401).json({ error: { code: 'unauthorized', message: 'Sign in as an administrator.' } });
    return;
  }

  const client = getAuthClient();
  if (!client) {
    res.status(503).json({ error: { code: 'auth_not_configured', message: 'Supabase auth is not configured for this service.' } });
    return;
  }

  try {
    const { data, error } = await client.auth.getClaims(match[1]);
    if (error || !data?.claims?.sub) {
      res.status(401).json({ error: { code: 'invalid_token', message: 'Your sign-in has expired. Please sign in again.' } });
      return;
    }
    const claims = data.claims as typeof data.claims & TokenClaims;
    if (claims.app_metadata?.role !== 'admin') {
      res.status(403).json({ error: { code: 'admin_required', message: 'Administrator access is required.' } });
      return;
    }
    next();
  } catch {
    res.status(503).json({ error: { code: 'auth_unavailable', message: 'Supabase token verification is unavailable.' } });
  }
}
