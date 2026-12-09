'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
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
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    setUser(null);
    router.replace('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
