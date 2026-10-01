
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import AuthLayout from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";

const Logout: React.FC = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleLogout = () => {
    logout();
    toast({
      title: "Logged out successfully",
      description: "You have been successfully logged out.",
    });
    navigate("/login");
  };

  const handleCancel = () => {
    navigate(-1);
  };

  return (
    <AuthLayout title="Logout" subtitle="Are you sure you want to logout?">
      <div className="flex flex-col items-center gap-6 pt-6">
        <div className="space-y-2 text-center">
          <p className="text-gray-400">
            You'll need to sign in again to access your account.
          </p>
        </div>

        <div className="flex w-full gap-4">
          <Button
            variant="outline"
            onClick={handleCancel}
            className="w-full"
          >
            Cancel
          </Button>
          <Button
            variant="default"
            onClick={handleLogout}
            className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90"
          >
            Logout
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
};

export default Logout;
