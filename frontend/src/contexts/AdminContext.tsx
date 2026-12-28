import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '@/utils/api';
import { queryClient } from '@/lib/query-client';
import { qk } from '@/hooks/query-keys';
import type { PublicUser } from '@/types/api.generated';

/** Admin-only cached data (dashboard, settings, the all-showtimes list) goes with the admin session. */
const forgetAdminData = () => {
  queryClient.removeQueries({ queryKey: qk.admin.all });
  queryClient.removeQueries({ queryKey: ['showtimes', 'admin'] });
};

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isAuthenticated: boolean;
}

interface AdminContextType {
  adminUser: AdminUser | null;
  /** Logs in against the API. Throws the API error on failure. */
  adminLogin: (email: string, password: string) => Promise<void>;
  adminLogout: () => void;
  isAdminAuthenticated: boolean;
}

const AdminContext = createContext<AdminContextType>({
  adminUser: null,
  adminLogin: async () => {},
  adminLogout: () => {},
  isAdminAuthenticated: false,
});

export const useAdmin = () => useContext(AdminContext);

const toAdmin = (data: PublicUser): AdminUser => ({
  id: data._id,
  name: data.name,
  email: data.email,
  role: data.role,
  isAuthenticated: true,
});

/**
 * The admin session is an HttpOnly cookie (ff_admin). The stored profile only lets the
 * layout render at once; it is confirmed with GET /users/session, and the server
 * re-checks the role on every request.
 */
const readSession = (): AdminUser | null => {
  const stored = authAPI.getCurrentAdmin();
  return stored?._id && stored.role === 'admin' ? toAdmin(stored) : null;
};

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(readSession);

  useEffect(() => {
    if (!readSession()) return;
    authAPI
      .restoreSession(true)
      .then((data) => setAdminUser(data?.role === 'admin' ? toAdmin(data) : null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'adminUser' || e.key === null) setAdminUser(readSession());
    };
    const onEnded = (e: Event) => {
      if ((e as CustomEvent).detail?.admin) {
        setAdminUser(null);
        forgetAdminData();
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('ff:session-ended', onEnded);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('ff:session-ended', onEnded);
    };
  }, []);

  const adminLogin = async (email: string, password: string) => {
    const data = await authAPI.adminLogin({ email, password });
    forgetAdminData();
    setAdminUser(toAdmin(data));
  };

  const adminLogout = () => {
    setAdminUser(null);
    forgetAdminData();
    void authAPI.adminLogout();
  };

  return (
    <AdminContext.Provider value={{ adminUser, adminLogin, adminLogout, isAdminAuthenticated: Boolean(adminUser) }}>
      {children}
    </AdminContext.Provider>
  );
};
