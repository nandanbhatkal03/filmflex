import React, { createContext, useState, useContext } from 'react';
import { authAPI } from '@/utils/api';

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

const toAdmin = (data: any): AdminUser => ({
  id: data._id,
  name: data.name,
  email: data.email,
  role: data.role,
  isAuthenticated: true,
});

/** An admin session exists only when the API issued an admin token. The server re-checks the role on every request. */
const readSession = (): AdminUser | null => {
  const token = localStorage.getItem('adminToken');
  const stored = authAPI.getCurrentAdmin();
  return token && stored?._id && stored.role === 'admin' ? toAdmin(stored) : null;
};

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(readSession);

  const adminLogin = async (email: string, password: string) => {
    const data = await authAPI.adminLogin({ email, password });
    setAdminUser(toAdmin(data));
  };

  const adminLogout = () => {
    authAPI.adminLogout();
    setAdminUser(null);
  };

  return (
    <AdminContext.Provider value={{ adminUser, adminLogin, adminLogout, isAdminAuthenticated: Boolean(adminUser) }}>
      {children}
    </AdminContext.Provider>
  );
};
