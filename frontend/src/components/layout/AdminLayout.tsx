
import React, { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";
import { useToast } from "@/hooks/use-toast";
import { useAdmin } from "@/contexts/AdminContext";

const AdminLayout: React.FC = () => {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isAdminAuthenticated } = useAdmin();

  useEffect(() => {
    const checkAuth = async () => {
      setIsLoading(true);
      try {
        if (isAdminAuthenticated) {
          setIsLoading(false);
        } else {
          toast({
            title: "Authentication required",
            description: "Please login to access the admin area",
            variant: "destructive",
          });
          navigate("/login");
        }
      } catch (error) {
        console.error("Auth error:", error);
        navigate("/login");
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, [navigate, toast, isAdminAuthenticated]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-filmflex-dark">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-filmflex-primary"></div>
      </div>
    );
  }

  if (!isAdminAuthenticated) {
    return null; // We're redirecting, so no need to render anything
  }

  return (
    <div className="flex min-h-screen bg-filmflex-dark">
      <AdminSidebar />
      <div className="flex flex-col flex-1">
        <AdminHeader />
        <main className="flex-grow p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
