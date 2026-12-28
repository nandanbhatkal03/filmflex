
import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut } from "lucide-react";
import { adminMenuItems as menuItems, useAdminLogout } from "./admin-nav";

const AdminSidebar: React.FC = () => {
  const location = useLocation();
  
  const logout = useAdminLogout();

  return (
    <aside className="w-64 bg-filmflex-dark border-r border-white/10 hidden md:block">
      <div className="p-6">
        <Link to="/admin" className="flex items-center">
          <h1 className="text-filmflex-primary-text text-xl font-bold">
            Film<span className="text-white">Flex</span>
            <span className="text-xs ml-2 text-white/70">ADMIN</span>
          </h1>
        </Link>
      </div>
      
      <nav className="mt-6" aria-label="Admin">
        <div className="px-4">
          {menuItems.map((item) => (
            <Link
              key={item.name}
              to={item.path}
              aria-current={location.pathname === item.path ? "page" : undefined}
              className={`flex items-center px-4 py-3 mb-2 rounded-lg transition-colors ${
                location.pathname === item.path
                  ? "bg-filmflex-primary text-white"
                  : "text-gray-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <item.icon className="h-5 w-5 mr-3" aria-hidden="true" />
              {item.name}
            </Link>
          ))}
        </div>
      </nav>
      
      <div className="absolute bottom-0 w-64 p-4 border-t border-white/10">
        <button type="button" onClick={logout} className="flex items-center text-gray-400 hover:text-white w-full px-4 py-3 transition-colors">
          <LogOut className="h-5 w-5 mr-3" aria-hidden="true" />
          Logout
        </button>
      </div>
    </aside>
  );
};

export default AdminSidebar;
