import { Home, Film, Calendar, BarChart3, Settings, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useAdmin } from "@/contexts/AdminContext";

/** The admin pages, shared by the desktop sidebar and the mobile navigation strip. */
export const adminMenuItems = [
  { name: "Dashboard", icon: Home, path: "/admin" },
  { name: "Movies", icon: Film, path: "/admin/movies" },
  { name: "Theaters", icon: Users, path: "/admin/theaters" },
  { name: "Showtimes", icon: Calendar, path: "/admin/showtimes" },
  { name: "Analytics", icon: BarChart3, path: "/admin/analytics" },
  { name: "Settings", icon: Settings, path: "/admin/settings" },
];

/** Ends the admin session and returns to the login page. */
export function useAdminLogout() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { adminLogout } = useAdmin();
  return () => {
    adminLogout();
    toast({ title: "Logged out", description: "You have been successfully logged out" });
    navigate("/login");
  };
}
