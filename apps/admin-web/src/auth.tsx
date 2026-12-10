import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(
  /\/+$/,
  '',
);

/** An admin account, as auth-service returns it. */
interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: 'driver' | 'provider' | 'admin';
}

interface AdminSession {
  token: string;
  user: AdminUser;
}

interface AdminAuth {
  user: AdminUser;
  /** fetch() with the admin token. A 401 signs the admin out. */
  apiFetch(path: string, init?: RequestInit): Promise<Response>;
  logout(): void;
}

const SESSION_KEY = 'ridefix:admin-session';
const AdminAuthContext = createContext<AdminAuth | null>(null);

function readSession(): AdminSession | null {
  try {
    const saved = window.localStorage.getItem(SESSION_KEY);
    return saved ? (JSON.parse(saved) as AdminSession) : null;
  } catch {
    return null;
  }
}

export function useAdminAuth(): AdminAuth {
  const value = useContext(AdminAuthContext);
  if (!value) throw new Error('AdminAuthProvider is missing');
  return value;
}

/** Shows the admin login until an admin signs in through auth-service, then the dashboard. */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(readSession);

  const logout = useCallback(() => {
    window.localStorage.removeItem(SESSION_KEY);
    setSession(null);
  }, []);

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (session) headers.set('Authorization', `Bearer ${session.token}`);
      if (init.body !== undefined) headers.set('Content-Type', 'application/json');
      const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
      if (response.status === 401) logout();
      return response;
    },
    [session, logout],
  );

  const value = useMemo(
    () => (session ? { user: session.user, apiFetch, logout } : null),
    [session, apiFetch, logout],
  );

  if (!value) {
    return (
      <LoginPage
        onSignedIn={(next) => {
          window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
          setSession(next);
        }}
      />
    );
  }
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

function LoginPage({ onSignedIn }: { onSignedIn: (session: AdminSession) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const body = (await response.json().catch(() => ({}))) as Partial<AdminSession> & {
        error?: { message?: string };
      };
      if (!response.ok || !body.token || !body.user) {
        throw new Error(body.error?.message ?? `Login failed (${response.status})`);
      }
      if (body.user.role !== 'admin') {
        throw new Error('This is not an admin account.');
      }
      onSignedIn({ token: body.token, user: body.user });
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? `Cannot reach the RideFix API at ${API_BASE}. Start the backend and check VITE_API_BASE_URL.`
          : cause instanceof Error
            ? cause.message
            : 'Login failed.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rf-login">
      <form className="rf-login-card" onSubmit={(event) => void submit(event)}>
        <img className="rf-login-mark" src="/ridefix-mark.svg" alt="" width={64} height={64} />
        <h1>
          RIDE<span>FIX</span> Admin
        </h1>
        <p>Sign in with an admin account.</p>
        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && (
          <p className="rf-login-error" role="alert">
            {error}
          </p>
        )}
        <button className="rf-primary" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
