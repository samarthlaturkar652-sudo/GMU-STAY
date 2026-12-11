import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, clearAuthToken, extractApiError, getAuthToken, setAuthToken } from '../lib/api.ts';
import { AuthProfile } from '../types/hostel.ts';

interface AuthResponsePayload {
  token: string;
  user: AuthProfile;
}

interface AuthContextValue {
  profile: AuthProfile | null;
  loading: boolean;
  needsAdminSetup: boolean;
  authError: string | null;
  portalView: 'ADMIN' | 'STUDENT';
  setPortalView: (view: 'ADMIN' | 'STUDENT') => void;
  clearAuthError: () => void;
  login: (email: string, password: string) => Promise<void>;
  registerStudent: (fullName: string, email: string, password: string) => Promise<void>;
  setupAdmin: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [portalView, setPortalViewState] = useState<'ADMIN' | 'STUDENT'>('ADMIN');

  const loadBootstrapStatus = useCallback(async () => {
    try {
      const { data } = await api.get<{ needsAdminSetup: boolean }>('/auth/bootstrap-status');
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
    } catch (err) {
      setNeedsAdminSetup(false);
      setAuthError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrapStatus();
  }, [loadBootstrapStatus]);

  const applyAuthenticatedSession = (payload: AuthResponsePayload) => {
    setAuthToken(payload.token);
    setProfile(payload.user);
    setPortalViewState(payload.user.role === 'ADMIN' ? 'ADMIN' : 'STUDENT');
    setNeedsAdminSetup(false);
    setAuthError(null);
  };

  const login = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const { data } = await api.post<AuthResponsePayload>('/auth/login', { email, password });
      applyAuthenticatedSession(data);
    } catch (err) {
      const msg = extractApiError(err);
      setAuthError(msg);
      throw err;
    }
  };

  const registerStudent = async (fullName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const { data } = await api.post<AuthResponsePayload>('/auth/register', {
        fullName,
        email,
        password,
      });
      applyAuthenticatedSession(data);
    } catch (err) {
      const msg = extractApiError(err);
      setAuthError(msg);
      throw err;
    }
  };

  const setupAdmin = async (fullName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const { data } = await api.post<AuthResponsePayload>('/auth/setup-admin', {
        fullName,
        email,
        password,
      });
      applyAuthenticatedSession(data);
    } catch (err) {
      const msg = extractApiError(err);
      setAuthError(msg);
      throw err;
    }
  };

  const logout = async () => {
    try {
      if (getAuthToken()) {
        await api.post('/auth/logout');
      }
    } catch {
      // Clear local session regardless of server response
    } finally {
      clearAuthToken();
      setProfile(null);
      setAuthError(null);
      void loadBootstrapStatus();
    }
  };

  const setPortalView = (view: 'ADMIN' | 'STUDENT') => {
    if (profile?.role !== 'ADMIN' && view === 'ADMIN') {
      return;
    }
    setPortalViewState(view);
  };

  const refreshProfile = async () => {
    if (!getAuthToken()) return;
    try {
      const { data } = await api.get<AuthProfile>('/auth/me');
      setProfile(data);
    } catch {
      clearAuthToken();
      setProfile(null);
    }
  };

  const clearAuthError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        needsAdminSetup,
        authError,
        portalView,
        setPortalView,
        clearAuthError,
        login,
        registerStudent,
        setupAdmin,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
