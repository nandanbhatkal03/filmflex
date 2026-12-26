import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '@/utils/api';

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

const toUser = (data: any): User => ({
  id: data._id,
  name: data.name,
  email: data.email,
  isAuthenticated: true,
});

/** A session exists only when the API issued a token for it. */
const readSession = (): User | null => {
  const token = localStorage.getItem('token');
  const stored = authAPI.getCurrentUser();
  return token && stored?._id ? toUser(stored) : null;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(readSession);

  // Keep tabs in sync (logging out in one tab logs out the others)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'token' || e.key === 'user' || e.key === null) setUser(readSession());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = async (email: string, password: string) => {
    const data = await authAPI.login({ email, password });
    setUser(toUser(data));
  };

  const logout = () => {
    authAPI.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: Boolean(user) }}>
      {children}
    </AuthContext.Provider>
  );
};
