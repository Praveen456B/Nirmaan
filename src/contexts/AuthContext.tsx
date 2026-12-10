import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiFetch } from '../lib/api.ts';
import type { AppRole, UserProfile } from '../types.ts';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: AppRole | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: (selectedPortal?: AppRole) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const intendedPortalRef = useRef<AppRole | null>(null);

  const loadBackendProfile = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      return;
    }

    const portalHint = intendedPortalRef.current;
    intendedPortalRef.current = null;

    try {
      const endpoint = portalHint ? `/api/me?portal=${portalHint}` : '/api/me';
      const me = await apiFetch<UserProfile>(endpoint);

      if (portalHint && me.role !== portalHint) {
        await firebaseSignOut(auth);
        setUser(null);
        setProfile(null);
        setAuthError(
          `Access restricted: ${me.email} is assigned the ${me.role} role and cannot sign in through the ${portalHint} portal.`
        );
        return;
      }

      setProfile(me);
      setAuthError(null);
    } catch (err: unknown) {
      await firebaseSignOut(auth).catch(() => undefined);
      setUser(null);
      setProfile(null);
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Unable to load authenticated profile.'
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setUser(nextUser);
      await loadBackendProfile(nextUser);
      if (active) {
        setLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadBackendProfile]);

  const signInWithGoogle = async (selectedPortal?: AppRole) => {
    setAuthError(null);
    intendedPortalRef.current = selectedPortal ?? null;
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      intendedPortalRef.current = null;
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    intendedPortalRef.current = null;
    setProfile(null);
    await firebaseSignOut(auth);
  };

  const refreshProfile = useCallback(async () => {
    await loadBackendProfile(auth.currentUser);
  }, [loadBackendProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: profile?.role ?? null,
        loading,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
