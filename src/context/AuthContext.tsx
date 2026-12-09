import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { api, extractApiError } from '../lib/api.ts';
import { AuthProfile } from '../types/hostel.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: AuthProfile | null;
  loading: boolean;
  authError: string | null;
  portalView: 'ADMIN' | 'STUDENT';
  setPortalView: (view: 'ADMIN' | 'STUDENT') => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [portalView, setPortalViewState] = useState<'ADMIN' | 'STUDENT'>('ADMIN');

  const fetchProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      setAuthError(null);
      const { data } = await api.get<AuthProfile>('/auth/me');
      setProfile(data);
      setPortalViewState(data.role === 'ADMIN' ? 'ADMIN' : 'STUDENT');
    } catch (err) {
      setAuthError(extractApiError(err));
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setLoading(true);
      await fetchProfile(user);
    });
    return () => unsubscribe();
  }, [fetchProfile]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setAuthError(msg);
      throw err;
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setFirebaseUser(null);
  };

  const setPortalView = (view: 'ADMIN' | 'STUDENT') => {
    if (profile?.role !== 'ADMIN' && view === 'ADMIN') {
      return;
    }
    setPortalViewState(view);
  };

  const refreshProfile = async () => {
    await fetchProfile(auth.currentUser);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        authError,
        portalView,
        setPortalView,
        signInWithGoogle,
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
