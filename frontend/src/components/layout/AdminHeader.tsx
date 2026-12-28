
import React from "react";
import { User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAdmin } from "@/contexts/AdminContext";
import { adminMenuItems, useAdminLogout } from "./admin-nav";

const AdminHeader: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const handleLogout = useAdminLogout();
  const { adminUser } = useAdmin();
  
  return (
    <header className="bg-filmflex-dark border-b border-white/10 sticky top-0 z-10">
      <div className="flex items-center justify-between h-16 px-4 md:px-6">
        <div className="md:hidden">
          <h1 className="text-filmflex-primary-text text-xl font-bold">
            Film<span className="text-white">Flex</span>
          </h1>
        </div>
        
        <div className="flex items-center ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="relative flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-filmflex-primary flex items-center justify-center text-white">
                  <User className="h-4 w-4" />
                </div>
                <span className="hidden md:block">{adminUser?.name || "Admin User"}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>My Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Profile</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/admin/settings")}>Settings</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout}>Logout</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {/* The sidebar is hidden below md, so phones get the same links as a scrollable strip. */}
      <nav aria-label="Admin" className="md:hidden flex gap-1 overflow-x-auto px-4 pb-2">
        {adminMenuItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            aria-current={location.pathname === item.path ? "page" : undefined}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${
              location.pathname === item.path ? "bg-filmflex-primary text-white" : "text-gray-300 hover:bg-white/5"
            }`}
          >
            {item.name}
          </Link>
        ))}
      </nav>
    </header>
  );
};

export default AdminHeader;
