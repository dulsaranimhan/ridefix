import AsyncStorage from '@react-native-async-storage/async-storage';
import { config } from '../config';

/**
 * RideFix sign-in, using our own auth-service through Kong:
 *   POST /auth/register, POST /auth/login, GET /auth/me
 * The login token is saved on this device and sent as `Authorization: Bearer <token>` on every
 * API call (see request-api.ts). The same file is used by the Driver and Provider apps.
 */
export type UserRole = 'driver' | 'provider' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: 'active' | 'blocked';
  createdAt: string;
}

/** Which kind of account this app is for. */
const APP_ROLE: UserRole = 'provider';
const STORAGE_KEY = 'ridefix:auth';
const TIMEOUT_MS = 10_000;

type Session = { token: string; user: AuthUser } | null;
type Listener = (user: AuthUser | null) => void;

let session: Session = null;
const listeners = new Set<Listener>();

function apiBase() {
  return config.apiBaseUrl.replace(/\/+$/, '');
}

function setSession(next: Session) {
  session = next;
  const write = next
    ? AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    : AsyncStorage.removeItem(STORAGE_KEY);
  write.catch((error: unknown) => console.warn('[auth] could not save the session', error));
  for (const listener of listeners) listener(next?.user ?? null);
}

async function authFetch(path: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${apiBase()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
  } catch {
    throw new Error(
      `Cannot reach RideFix at ${apiBase()}. Check that the backend is running and this device is on the same network.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

async function errorMessage(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
  return body.error?.message ?? fallback;
}

function acceptLogin(token: string, user: AuthUser) {
  if (user.role !== APP_ROLE) {
    throw new Error(
      `This is a ${user.role} account. Use the RideFix ${user.role === 'provider' ? 'Provider' : 'Driver'} app instead.`,
    );
  }
  setSession({ token, user });
  return user;
}

export const auth = {
  /** The current token, or null when signed out. */
  token(): string | null {
    return session?.token ?? null;
  },

  user(): AuthUser | null {
    return session?.user ?? null;
  },

  /** Called on every sign-in, sign-out and session expiry. Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Loads the saved session at app start and checks it is still valid (not expired or blocked). */
  async restore(): Promise<AuthUser | null> {
    const saved = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
    if (!saved) {
      setSession(null);
      return null;
    }
    const parsed = JSON.parse(saved) as NonNullable<Session>;
    session = parsed;
    try {
      const response = await authFetch('/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${parsed.token}` },
      });
      if (response.status === 401 || response.status === 403) {
        setSession(null);
        return null;
      }
      if (response.ok) {
        const body = (await response.json()) as { user: AuthUser };
        setSession({ token: parsed.token, user: body.user });
        return body.user;
      }
    } catch {
      // Offline: keep the saved session; the next API call will check it again.
    }
    setSession(parsed);
    return parsed.user;
  },

  async signIn(email: string, password: string): Promise<AuthUser> {
    const response = await authFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    });
    if (!response.ok) throw new Error(await errorMessage(response, 'Sign-in failed.'));
    const body = (await response.json()) as { token: string; user: AuthUser };
    return acceptLogin(body.token, body.user);
  },

  async register(input: { email: string; password: string; fullName: string }): Promise<AuthUser> {
    const response = await authFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...input, email: input.email.trim(), role: APP_ROLE }),
    });
    if (!response.ok) throw new Error(await errorMessage(response, 'Could not create the account.'));
    const body = (await response.json()) as { token: string; user: AuthUser };
    return acceptLogin(body.token, body.user);
  },

  signOut() {
    setSession(null);
  },

  /** An API answered 401: the token expired or the account was blocked. */
  expired() {
    if (session) setSession(null);
  },
};
