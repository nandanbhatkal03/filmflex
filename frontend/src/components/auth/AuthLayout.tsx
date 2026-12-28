
import React from "react";

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, subtitle }) => {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-filmflex-secondary">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-6">
          <h1 className="text-filmflex-primary-text text-3xl font-bold">
            Film<span className="text-white">Flex</span>
          </h1>
        </div>
        
        <div className="bg-filmflex-dark rounded-xl shadow-2xl border border-white/10 overflow-hidden p-6">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-white">{title}</h2>
            {subtitle && <p className="mt-2 text-gray-400">{subtitle}</p>}
          </div>
          
          {children}
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
