import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { apiRequest, setMemoryToken } from '../utils/apiClient';
import { ensureSupabaseClient, getSupabaseClient } from '../lib/supabase';

export type AuthRole = 'admin' | 'cliente' | 'profissional';

export interface AuthUserPreferences {
  notifyOrders: boolean;
  notifyAppointments: boolean;
  notifyMessages: boolean;
}

export interface AuthUser {
  id: string;
  role: AuthRole;
  email: string;
  username: string;
  name: string;
  phone: string;
  document: string;
  city: string;
  bio: string;
  specialties: string;
  avatarUrl: string;
  bannerUrl: string;
  approved: boolean;
  active: boolean;
  preferences: AuthUserPreferences;
  createdAt: string;
  updatedAt: string;
}

interface SessionResponse {
  authenticated: boolean;
  needsAdminSetup: boolean;
  adminEmailHint?: string;
  storageAuthenticated?: boolean;
  storageNotice?: string;
  envStatus?: {
    supabaseConfigured: boolean;
    adminUserIdConfigured: boolean;
  };
  user: AuthUser | null;
}

export interface LoginAttemptOutcome {
  ok: boolean;
  error?: string;
  locked?: boolean;
  retryAfterSeconds?: number;
  lockedUntil?: number | null;
  lockLevel?: number;
  attemptsRemaining?: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  needsAdminSetup: boolean;
  adminEmailHint: string;
  storageAuthenticated: boolean;
  storageNotice?: string;
  loading: boolean;
  refreshSession: () => Promise<void>;
  renewSession: () => Promise<{ ok: boolean; error?: string }>;
  setupAdmin: (data: {
    email: string;
    name: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  login: (data: {
    loginType: AuthRole;
    email?: string;
    username?: string;
    password: string;
  }) => Promise<LoginAttemptOutcome>;
  getLoginLockStatus: (data: {
    loginType: AuthRole;
    identifier: string;
  }) => Promise<{
    locked: boolean;
    retryAfterSeconds: number;
    lockedUntil: number | null;
    lockLevel: number;
    attemptsRemaining: number;
  }>;
  register: (data: {
    role: 'cliente' | 'profissional';
    name: string;
    username: string;
    email: string;
    phone: string;
    specialties?: string;
    password: string;
  }) => Promise<{
    ok: boolean;
    pendingApproval?: boolean;
    message?: string;
    error?: string;
  }>;
  requestRecovery: (data: {
    role: AuthRole;
    identifier: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  updateProfile: (
    patch: Partial<AuthUser>
  ) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [adminEmailHint, setAdminEmailHint] = useState(
    'belamulheroficial.br@gmail.com'
  );
  const [storageAuthenticated, setStorageAuthenticated] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const [res] = await Promise.all([
      apiRequest<SessionResponse>('/api/auth/session'),
      ensureSupabaseClient(),
    ]);
    if (res.ok && res.data) {
      setUser(res.data.user);
      setNeedsAdminSetup(res.data.needsAdminSetup);
      setStorageAuthenticated(Boolean(res.data.storageAuthenticated));
      setStorageNotice(res.data.storageNotice);
      if (res.data.adminEmailHint) {
        setAdminEmailHint(res.data.adminEmailHint);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const renewSession = useCallback(async () => {
    const res = await apiRequest<{
      authenticated: boolean;
      storageAuthenticated?: boolean;
      storageNotice?: string;
      user: AuthUser;
      token: string;
    }>('/api/auth/refresh', { method: 'POST' });
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Falha ao renovar sessão.' };
    }
    setMemoryToken(res.data.token);
    setUser(res.data.user);
    setStorageAuthenticated(Boolean(res.data.storageAuthenticated));
    setStorageNotice(res.data.storageNotice);
    return { ok: true };
  }, []);

  const setupAdmin = useCallback(
    async (data: { email: string; name: string; password: string }) => {
      const res = await apiRequest<{ user: AuthUser; token: string }>(
        '/api/auth/setup-admin',
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      );
      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || 'Falha ao configurar ADM.' };
      }
      setMemoryToken(res.data.token);
      setUser(res.data.user);
      setNeedsAdminSetup(false);
      setStorageAuthenticated(false);
      setStorageNotice(undefined);
      return { ok: true };
    },
    []
  );

  const getLoginLockStatus = useCallback(
    async (data: { loginType: AuthRole; identifier: string }) => {
      const qs = new URLSearchParams({
        loginType: data.loginType,
        identifier: data.identifier.trim().toLowerCase(),
      });
      const res = await apiRequest<{
        locked: boolean;
        retryAfterSeconds: number;
        lockedUntil: number | null;
        lockLevel: number;
        attemptsRemaining: number;
      }>(`/api/auth/login-status?${qs.toString()}`);
      if (!res.ok || !res.data) {
        return {
          locked: false,
          retryAfterSeconds: 0,
          lockedUntil: null,
          lockLevel: 0,
          attemptsRemaining: 3,
        };
      }
      return res.data;
    },
    []
  );

  const login = useCallback(
    async (data: {
      loginType: AuthRole;
      email?: string;
      username?: string;
      password: string;
    }): Promise<LoginAttemptOutcome> => {
      const res = await apiRequest<{
        user?: AuthUser;
        token?: string;
        storageAuthenticated?: boolean;
        storageNotice?: string;
        error?: string;
        locked?: boolean;
        retryAfterSeconds?: number;
        lockedUntil?: number | null;
        lockLevel?: number;
        attemptsRemaining?: number;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      if (!res.ok || !res.data || !res.data.user || !res.data.token) {
        return {
          ok: false,
          error: res.error || 'Falha ao autenticar.',
          locked: Boolean(res.data?.locked),
          retryAfterSeconds: res.data?.retryAfterSeconds ?? 0,
          lockedUntil: res.data?.lockedUntil ?? null,
          lockLevel: res.data?.lockLevel ?? 0,
          attemptsRemaining: res.data?.attemptsRemaining,
        };
      }
      setMemoryToken(res.data.token);
      setUser(res.data.user);
      setStorageAuthenticated(Boolean(res.data.storageAuthenticated));
      setStorageNotice(res.data.storageNotice);
      return { ok: true };
    },
    []
  );

  const register = useCallback(
    async (data: {
      role: 'cliente' | 'profissional';
      name: string;
      username: string;
      email: string;
      phone: string;
      specialties?: string;
      password: string;
    }) => {
      const res = await apiRequest<{
        pendingApproval: boolean;
        message?: string;
        user: AuthUser;
        token?: string;
        storageAuthenticated?: boolean;
        storageNotice?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || 'Falha ao cadastrar conta.' };
      }
      if (!res.data.pendingApproval && res.data.token) {
        setMemoryToken(res.data.token);
        setUser(res.data.user);
        setStorageAuthenticated(Boolean(res.data.storageAuthenticated));
        setStorageNotice(res.data.storageNotice);
      }
      return {
        ok: true,
        pendingApproval: res.data.pendingApproval,
        message: res.data.message,
      };
    },
    []
  );

  const requestRecovery = useCallback(
    async (data: { role: AuthRole; identifier: string }) => {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/auth/recover/request',
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      );
      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || 'Falha ao solicitar recuperação.' };
      }
      return { ok: true, message: res.data.message };
    },
    []
  );

  const updateProfile = useCallback(async (patch: Partial<AuthUser>) => {
    const res = await apiRequest<{ user: AuthUser }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Falha ao atualizar perfil.' };
    }
    setUser(res.data.user);
    return { ok: true };
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const res = await apiRequest<{ ok: boolean }>('/api/account/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) {
        return { ok: false, error: res.error || 'Falha ao alterar senha.' };
      }
      return { ok: true };
    },
    []
  );

  const logout = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore client-side signOut failures after server session revocation
      }
    }
    setMemoryToken(null);
    setUser(null);
    setStorageAuthenticated(false);
    setStorageNotice(undefined);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        needsAdminSetup,
        adminEmailHint,
        storageAuthenticated,
        storageNotice,
        loading,
        refreshSession,
        renewSession,
        setupAdmin,
        login,
        getLoginLockStatus,
        register,
        requestRecovery,
        updateProfile,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
