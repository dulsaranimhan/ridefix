import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

// Admin sign-in uses RideFix's own auth-service through Kong (POST /auth/login, GET /auth/me).
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');
// Kept for this browser tab only, so closing the tab signs the admin out.
const TOKEN_KEY = 'ridefix.admin.token';

type AuthStatus = 'checking' | 'signed-out' | 'not-admin' | 'authenticated';
type AuthUser = { id: string; email: string; fullName: string; role: 'driver' | 'provider' | 'admin' };
type AdminAuthValue = {
  status: AuthStatus;
  email: string;
  accessToken: string | null;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Call when an API answers 401: the token has expired or the account was blocked. */
  sessionExpired: () => void;
};

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function useAdminAuth() {
  const value = useContext(AdminAuthContext);
  if (!value) throw new Error('AdminAuthProvider is missing');
  return value;
}

function readStoredToken(): string | null {
  try { return window.sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function storeToken(token: string | null) {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* storage unavailable: the session lasts until reload */ }
}

async function readError(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ?? fallback;
  } catch { return fallback; }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [email, setEmail] = useState('');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState('');

  const accept = useCallback((token: string, user: AuthUser) => {
    if (user.role !== 'admin') {
      storeToken(null);
      setAccessToken(null);
      setEmail(user.email);
      setError('This account is not an administrator. Admin accounts are created with the seed:admin script.');
      setStatus('not-admin');
      return;
    }
    storeToken(token);
    setAccessToken(token);
    setEmail(user.email);
    setError('');
    setStatus('authenticated');
  }, []);

  // On page load, reuse a saved token if auth-service still accepts it.
  useEffect(() => {
    const saved = readStoredToken();
    if (!saved) { setStatus('signed-out'); return; }
    let active = true;
    void fetch(`${API_BASE}/auth/me`, { headers: { Authorization: `Bearer ${saved}` } })
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) { storeToken(null); setStatus('signed-out'); return; }
        const body = (await response.json()) as { user: AuthUser };
        accept(saved, body.user);
      })
      .catch(() => { if (active) setStatus('signed-out'); });
    return () => { active = false; };
  }, [accept]);

  const signIn = useCallback(async (inputEmail: string, password: string) => {
    setError('');
    setStatus('checking');
    let response: Response;
    try {
      response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inputEmail.trim(), password }),
      });
    } catch {
      setError(`Could not reach RideFix at ${API_BASE}. Start the backend (docker compose up) and try again.`);
      setStatus('signed-out');
      return;
    }
    if (!response.ok) {
      setError(await readError(response, 'Sign-in failed.'));
      setStatus('signed-out');
      return;
    }
    const body = (await response.json()) as { token: string; user: AuthUser };
    accept(body.token, body.user);
  }, [accept]);

  const signOut = useCallback(async () => {
    storeToken(null);
    setEmail('');
    setAccessToken(null);
    setError('');
    setStatus('signed-out');
  }, []);

  const sessionExpired = useCallback(() => {
    storeToken(null);
    setAccessToken(null);
    setError('Your session has ended. Please sign in again.');
    setStatus('signed-out');
  }, []);

  const value = useMemo(
    () => ({ status, email, accessToken, error, signIn, signOut, sessionExpired }),
    [status, email, accessToken, error, signIn, signOut, sessionExpired],
  );
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function AdminSignIn() {
  const { status, error, signIn, signOut } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const busy = status === 'checking';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await signIn(email, password);
  }

  return (
    <main className="rf-auth-page">
      <section className="rf-auth-card" aria-labelledby="admin-sign-in-title">
        <div className="rf-auth-brand"><span className="rf-auth-mark">R</span><strong>Ride<span>Fix</span></strong></div>
        <p className="rf-auth-kicker">OPERATIONS</p>
        <h1 id="admin-sign-in-title">Admin sign in</h1>
        <p className="rf-auth-copy">Sign in with an administrator account for this RideFix project.</p>
        {error && <div className="rf-admin-error" role="alert">{error}</div>}
        {status === 'not-admin' && <button className="rf-link-button" type="button" onClick={() => void signOut()}>Use another account</button>}
        <form className="rf-auth-form" onSubmit={(event) => void submit(event)}>
          <label>Email address<input autoComplete="username" type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
          <label>Password<input autoComplete="current-password" type="password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
          <button className="rf-primary rf-full" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="rf-auth-footnote">Admin accounts are created by a project administrator with the auth-service seed:admin script; public admin sign-up is disabled.</p>
      </section>
    </main>
  );
}
