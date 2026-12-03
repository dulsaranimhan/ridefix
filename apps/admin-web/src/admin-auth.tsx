import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { Session } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? '';
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;

type AuthStatus = 'checking' | 'missing-config' | 'signed-out' | 'not-admin' | 'authenticated';
type AdminAuthValue = {
  status: AuthStatus;
  email: string;
  accessToken: string | null;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function useAdminAuth() {
  const value = useContext(AdminAuthContext);
  if (!value) throw new Error('AdminAuthProvider is missing');
  return value;
}

async function isAdminSession(session: Session) {
  if (!supabase) return false;
  const { data, error } = await supabase.auth.getClaims(session.access_token);
  if (error || !data?.claims) return false;
  const metadata = data.claims.app_metadata as { role?: unknown } | undefined;
  return metadata?.role === 'admin';
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(supabase ? 'checking' : 'missing-config');
  const [email, setEmail] = useState('');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState('');

  const acceptSession = useCallback(async (session: Session | null) => {
    if (!session || !supabase) {
      setEmail('');
      setAccessToken(null);
      setStatus(supabase ? 'signed-out' : 'missing-config');
      return;
    }
    try {
      if (await isAdminSession(session)) {
        setEmail(session.user.email ?? 'Administrator');
        setAccessToken(session.access_token);
        setError('');
        setStatus('authenticated');
      } else {
        setEmail(session.user.email ?? '');
        setAccessToken(null);
        setError('This account does not have admin access. Ask a project administrator to grant the admin role.');
        setStatus('not-admin');
      }
    } catch {
      setEmail('');
      setAccessToken(null);
      setError('Could not verify your Supabase session. Check your connection and try again.');
      setStatus('signed-out');
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) void acceptSession(data.session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer SDK calls until after the auth callback releases its internal lock.
      queueMicrotask(() => { if (active) void acceptSession(session); });
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [acceptSession]);

  const signIn = useCallback(async (inputEmail: string, password: string) => {
    if (!supabase) return;
    setError('');
    setStatus('checking');
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: inputEmail.trim(), password,
    });
    if (signInError || !data.session) {
      setError(signInError?.message ?? 'Sign-in failed.');
      setStatus('signed-out');
      return;
    }
    await acceptSession(data.session);
  }, [acceptSession]);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setEmail('');
    setAccessToken(null);
    setError('');
    setStatus('signed-out');
  }, []);

  const value = useMemo(() => ({ status, email, accessToken, error, signIn, signOut }), [status, email, accessToken, error, signIn, signOut]);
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
        {status === 'missing-config' && <div className="rf-admin-error" role="alert">Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in apps/admin-web/.env, then restart Vite.</div>}
        {error && <div className="rf-admin-error" role="alert">{error}</div>}
        {status === 'not-admin' && <button className="rf-link-button" type="button" onClick={() => void signOut()}>Sign out and use another account</button>}
        {status !== 'missing-config' && (
          <form className="rf-auth-form" onSubmit={(event) => void submit(event)}>
            <label>Email address<input autoComplete="username" type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
            <label>Password<input autoComplete="current-password" type="password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
            <button className="rf-primary rf-full" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        )}
        <p className="rf-auth-footnote">Admin accounts are provisioned by a project administrator; public admin sign-up is disabled.</p>
      </section>
    </main>
  );
}
