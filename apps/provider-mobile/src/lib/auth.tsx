import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import * as authClient from './auth-client';
import type { AuthUser } from './auth-client';

interface AuthState {
  user: AuthUser | null;
  /** True until the saved session has been read on app start. */
  loading: boolean;
  login(input: { email: string; password: string }): Promise<void>;
  register(input: { email: string; password: string; fullName: string }): Promise<void>;
  logout(): Promise<void>;
  updateProfile(input: { fullName: string; phone: string }): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Holds the signed-in provider and restores the saved session when the app starts. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const session = await authClient.restoreSession();
        if (!mounted) return;
        setUser(session.user);
        setLoading(false);
        const fresh = await session.refresh();
        if (mounted) setUser(fresh);
      } catch {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (input: { email: string; password: string }) => {
    setUser(await authClient.login(input));
  }, []);

  const register = useCallback(
    async (input: { email: string; password: string; fullName: string }) => {
      setUser(await authClient.register(input));
    },
    [],
  );

  const logout = useCallback(async () => {
    await authClient.logout();
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (input: { fullName: string; phone: string }) => {
    setUser(await authClient.updateProfile(input));
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateProfile }),
    [user, loading, login, register, logout, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
