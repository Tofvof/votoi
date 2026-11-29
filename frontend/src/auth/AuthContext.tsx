import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest, onInvalidSession, restoreAccessToken, setAccessToken } from '../api/client';

export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
  profile: { fullName: string; username: string | null; avatarUrl: string | null } | null;
  preferences: {
    nativeLanguageCode: string;
    activeLanguageCode: string;
    interfaceLanguageCode: string;
    dailyGoalWords: number;
    dailyGoalMinutes: number;
    theme: string;
    topics: string[];
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  status: 'loading' | 'anonymous' | 'authenticated';
  backendAvailable: boolean | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, nativeLanguageCode: string) => Promise<void>;
  logout: () => Promise<void>;
  clearLocalSession: () => void;
}

const anonymousValue: AuthContextValue = {
  user: null,
  status: 'anonymous',
  backendAvailable: null,
  login: async () => { throw new Error('Authentication provider is not mounted'); },
  register: async () => { throw new Error('Authentication provider is not mounted'); },
  logout: async () => {},
  clearLocalSession: () => {},
};

const AuthContext = createContext<AuthContextValue>(anonymousValue);

interface TokenResponse {
  accessToken: string;
}

interface UserResponse {
  user: AuthUser;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const tokens = await restoreAccessToken();
        if (!tokens) {
          if (active) {
            setBackendAvailable(true);
            setStatus('anonymous');
          }
          return;
        }
        const response = await apiRequest<UserResponse>('/auth/me');
        if (active) {
          setUser(response.user);
          setBackendAvailable(true);
          setStatus('authenticated');
        }
      } catch {
        if (active) {
          setAccessToken(null);
          setBackendAvailable(false);
          setStatus('anonymous');
        }
      }
    })();
    return () => { active = false; };
  }, []);

  const acceptTokens = useCallback(async (tokens: TokenResponse) => {
    setAccessToken(tokens.accessToken);
    const response = await apiRequest<UserResponse>('/auth/me');
    setUser(response.user);
    setBackendAvailable(true);
    setStatus('authenticated');
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const tokens = await apiRequest<TokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await acceptTokens(tokens);
  }, [acceptTokens]);

  const register = useCallback(async (name: string, email: string, password: string, nativeLanguageCode: string) => {
    const tokens = await apiRequest<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, nativeLanguageCode }),
    });
    await acceptTokens(tokens);
  }, [acceptTokens]);

  const clearLocalSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus('anonymous');
  }, []);
  useEffect(() => onInvalidSession(clearLocalSession), [clearLocalSession]);
  const logout = useCallback(async () => {
    await apiRequest<void>('/auth/logout', { method: 'POST' });
    clearLocalSession();
  }, [clearLocalSession]);

  const value = useMemo(() => ({ user, status, backendAvailable, login, register, logout, clearLocalSession }), [user, status, backendAvailable, login, register, logout, clearLocalSession]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
