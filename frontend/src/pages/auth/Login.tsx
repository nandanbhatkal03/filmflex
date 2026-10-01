
import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import AuthLayout from "@/components/auth/AuthLayout";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { authAPI } from "@/utils/api";
import { Loader2 } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;

const Login: React.FC = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login, isAuthenticated } = useAuth();
  const { adminLogin, isAdminAuthenticated } = useAdmin();
  
  const from = location.state?.from?.pathname || "/";

  // Redirect if already logged in
  useEffect(() => {
    if (isAuthenticated && !isAdmin) {
      navigate(from);
    }
    if (isAdminAuthenticated && isAdmin) {
      navigate("/admin");
    }
  }, [isAuthenticated, isAdminAuthenticated, navigate, from, isAdmin]);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginValues) => {
    try {
      setIsLoading(true);
      
      // Admin login handling
      if (isAdmin) {
        const success = await adminLogin(values.email, values.password);
        
        if (success) {
          toast({
            title: "Admin login successful",
            description: "Redirecting you to admin dashboard...",
          });
          navigate("/admin");
        } else {
          toast({
            title: "Login failed",
            description: "Invalid admin credentials. Use admin@flimflex.com / admin123",
            variant: "destructive",
          });
        }
        return;
      }
      
      try {
        // Try to login with backend API first
        const loginData = {
          email: values.email,
          password: values.password
        };
        const userData = await authAPI.login(loginData);
        
        // If successful, also update the AuthContext
        await login(values.email, values.password);
        
        toast({
          title: "Login successful",
          description: "Welcome back to FilmFlex!",
        });
        navigate(from);
      } catch (apiError: any) {
        console.error("API Login error:", apiError);
        
        // Fallback to context login if API fails
        const success = await login(values.email, values.password);
        
        if (success) {
          toast({
            title: "Login successful",
            description: "Welcome back to FilmFlex!",
          });
          navigate(from);
        } else {
          toast({
            title: "Login failed",
            description: apiError.response?.data?.message || "Invalid credentials. Please try again.",
            variant: "destructive",
          });
        }
      }
    } catch (error: any) {
      console.error("Login error:", error);
      toast({
        title: "Login failed",
        description: error.message || "An error occurred during login",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout 
      title="Welcome Back" 
      subtitle="Sign in to continue your movie journey"
    >
      <div className="flex justify-center mb-6">
        <div className="inline-flex rounded-md border border-white/10 overflow-hidden">
          <button
            type="button"
            className={`px-4 py-2 text-sm ${!isAdmin ? 'bg-filmflex-primary text-white' : 'bg-transparent text-gray-400'}`}
            onClick={() => setIsAdmin(false)}
          >
            User
          </button>
          <button
            type="button"
            className={`px-4 py-2 text-sm ${isAdmin ? 'bg-filmflex-primary text-white' : 'bg-transparent text-gray-400'}`}
            onClick={() => setIsAdmin(true)}
          >
            Admin
          </button>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input 
                    placeholder={isAdmin ? "admin@flimflex.com" : "name@example.com"} 
                    {...field} 
                    className="bg-filmflex-secondary/50"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>Password</FormLabel>
                  {!isAdmin && (
                    <Link 
                      to="/forgot-password" 
                      className="text-sm text-filmflex-primary hover:underline"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <FormControl>
                  <Input 
                    type="password" 
                    placeholder={isAdmin ? "admin123" : "••••••••"} 
                    {...field} 
                    className="bg-filmflex-secondary/50"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button 
            type="submit" 
            className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isAdmin ? "Signing in as Admin..." : "Signing in..."}
              </>
            ) : (
              isAdmin ? "Admin Sign In" : "Sign In"
            )}
          </Button>
        </form>
      </Form>

      {!isAdmin && (
        <div className="mt-6 text-center">
          <p className="text-gray-400">
            Don't have an account?{" "}
            <Link to="/register" className="text-filmflex-primary hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      )}
      
      {isAdmin && (
        <div className="mt-6 text-center">
          <p className="text-gray-400 text-xs">
            Admin credentials: admin@flimflex.com / admin123
          </p>
        </div>
      )}
    </AuthLayout>
  );
};

export default Login;
