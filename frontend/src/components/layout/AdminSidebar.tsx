
import React from "react";
import { Link, useLocation } from "react-router-dom";
import { 
  Home,
  Film,
  Calendar,
  BarChart3,
  Settings,
  Users,
  LogOut 
} from "lucide-react";

const AdminSidebar: React.FC = () => {
  const location = useLocation();
  
  const menuItems = [
    { name: "Dashboard", icon: Home, path: "/admin" },
    { name: "Movies", icon: Film, path: "/admin/movies" },
    { name: "Theaters", icon: Users, path: "/admin/theaters" },
    { name: "Showtimes", icon: Calendar, path: "/admin/showtimes" },
    { name: "Analytics", icon: BarChart3, path: "/admin/analytics" },
    { name: "Settings", icon: Settings, path: "/admin/settings" }
  ];

  return (
    <aside className="w-64 bg-filmflex-dark border-r border-white/10 hidden md:block">
      <div className="p-6">
        <Link to="/admin" className="flex items-center">
          <h1 className="text-filmflex-primary text-xl font-bold">
            Film<span className="text-white">Flex</span>
            <span className="text-xs ml-2 text-white/70">ADMIN</span>
          </h1>
        </Link>
      </div>
      
      <nav className="mt-6">
        <div className="px-4">
          {menuItems.map((item) => (
            <Link
              key={item.name}
              to={item.path}
              className={`flex items-center px-4 py-3 mb-2 rounded-lg transition-colors ${
                location.pathname === item.path
                  ? "bg-filmflex-primary text-white"
                  : "text-gray-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <item.icon className="h-5 w-5 mr-3" />
              {item.name}
            </Link>
          ))}
        </div>
      </nav>
      
      <div className="absolute bottom-0 w-64 p-4 border-t border-white/10">
        <button className="flex items-center text-gray-400 hover:text-white w-full px-4 py-3 transition-colors">
          <LogOut className="h-5 w-5 mr-3" />
          Logout
        </button>
      </div>
    </aside>
  );
};

export default AdminSidebar;
