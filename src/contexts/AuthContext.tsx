'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';

export interface AuthUser {
  id: string;
  loginId: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'COORDINATOR' | 'TEACHER' | 'RESIDENTIAL_STAFF' | 'STUDENT';
  email?: string | null;
  phone?: string | null;
  locale: string;
  studentProfile?: {
    id: string;
    studentIdNumber: string;
    registrationNo: string;
    batchId: string;
    level: string;
    educationBackground: string;
    photoUrl?: string | null;
    status: string;
    batch?: { id: string; code: string; name: string; batchNumber: number; level: string };
  } | null;
  teacherProfile?: {
    id: string;
    teacherCode: string;
    designation: string;
    department: string;
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  setSessionUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const SESSION_CACHE_KEY = 'assdi_sbmc_auth_user';

function readCachedUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!user) {
      window.sessionStorage.removeItem(SESSION_CACHE_KEY);
      return;
    }
    window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  setSessionUser: () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const userRef = useRef<AuthUser | null>(null);
  const router = useRouter();

  const setSessionUser = useCallback((nextUser: AuthUser | null) => {
    userRef.current = nextUser;
    setUser(nextUser);
    writeCachedUser(nextUser);
    setLoading(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const cached = readCachedUser();
    if (cached && !userRef.current) {
      userRef.current = cached;
      setUser(cached);
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch('/api/v1/auth/me', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setSessionUser(data.user || null);
          return;
        }
        if (res.status === 401 || res.status === 403) {
          setSessionUser(null);
          return;
        }
      } catch {
        // Transient network hiccup; retry once before giving up
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    // Preserve any active tab session on transient 5xx/network glitches;
    // API endpoints still enforce HttpOnly cookie auth on the server.
    if (!userRef.current) {
      setSessionUser(null);
    } else {
      setLoading(false);
    }
  }, [setSessionUser]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setSessionUser(null);
    router.replace('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, setSessionUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
