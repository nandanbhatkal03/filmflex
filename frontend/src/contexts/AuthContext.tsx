import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '@/utils/api';
import type { PublicUser } from '@/types/api.generated';
import { queryClient } from '@/lib/query-client';

/**
 * Cached answers can belong to the previous customer (profile, bookings, seats
 * "locked by you"), so a change of customer starts from an empty cache.
 */
const forgetCustomerData = () => queryClient.clear();

interface User {
  id: string;
  name: string;
  email: string;
  isAuthenticated: boolean;
}

interface AuthContextType {
  user: User | null;
  /** Logs in against the API. Throws the API error on failure. */
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  login: async () => {},
  logout: () => {},
  isAuthenticated: false,
});

export const useAuth = () => useContext(AuthContext);

const toUser = (data: PublicUser): User => ({
  id: data._id,
  name: data.name,
  email: data.email,
  isAuthenticated: true,
});

/**
 * The session itself is an HttpOnly cookie the page cannot read. The stored profile lets
 * the header render at once; the provider then confirms it with GET /users/session.
 */
const readSession = (): User | null => {
  const stored = authAPI.getCurrentUser();
  return stored?._id ? toUser(stored) : null;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(readSession);

  // Confirm the stored profile against the cookie (it may have expired or been revoked).
  useEffect(() => {
    if (!readSession()) return;
    authAPI
      .restoreSession(false)
      .then((data) => setUser(data ? toUser(data) : null))
      .catch(() => {}); // offline: keep the stored profile; the next request decides
  }, []);

  // Keep tabs in sync (logging out in one tab logs out the others), and drop the
  // session when the API says it has ended.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'user' || e.key === null) setUser(readSession());
    };
    const onEnded = (e: Event) => {
      if (!(e as CustomEvent).detail?.admin) {
        setUser(null);
        forgetCustomerData();
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('ff:session-ended', onEnded);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('ff:session-ended', onEnded);
    };
  }, []);

  const login = async (email: string, password: string) => {
    const data = await authAPI.login({ email, password });
    forgetCustomerData();
    setUser(toUser(data));
  };

  const logout = () => {
    setUser(null);
    forgetCustomerData();
    void authAPI.logout();
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: Boolean(user) }}>
      {children}
    </AuthContext.Provider>
  );
};
