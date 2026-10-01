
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
import { passwordResetAPI } from "@/utils/api";
import { Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const resetSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type ResetValues = z.infer<typeof resetSchema>;

const ResetPassword: React.FC = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [token, setToken] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isValidating, setIsValidating] = useState<boolean>(true);
  const [isTokenValid, setIsTokenValid] = useState<boolean>(false);
  const [resetSuccess, setResetSuccess] = useState<boolean>(false);
  
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  // Extract token from URL on component mount
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const tokenFromUrl = searchParams.get("token");
    
    if (!tokenFromUrl) {
      setIsValidating(false);
      return;
    }
    
    setToken(tokenFromUrl);
    validateToken(tokenFromUrl);
  }, [location]);

  // Validate the token
  const validateToken = async (tokenToValidate: string) => {
    try {
      const response = await passwordResetAPI.validateToken(tokenToValidate);
      setIsTokenValid(response.valid);
    } catch (error) {
      console.error('Token validation error:', error);
      setIsTokenValid(false);
    } finally {
      setIsValidating(false);
    }
  };

  const onSubmit = async (values: ResetValues) => {
    if (!token) {
      toast({
        title: "Error",
        description: "Reset token is missing",
        variant: "destructive",
      });
      return;
    }
    
    try {
      setIsLoading(true);
      await passwordResetAPI.resetPassword(token, values.password);
      setResetSuccess(true);
      toast({
        title: "Password reset successful",
        description: "Your password has been updated",
        variant: "default",
      });
      
      // Redirect to login after 3 seconds
      setTimeout(() => {
        navigate("/login");
      }, 3000);
    } catch (error) {
      console.error('Password reset error:', error);
      toast({
        title: "Error",
        description: "There was a problem resetting your password. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const renderContent = () => {
    // Show loading spinner while validating token
    if (isValidating) {
      return (
        <div className="flex flex-col items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary mb-4" />
          <p className="text-gray-500">Validating your reset link...</p>
        </div>
      );
    }
    
    // Show error if token is invalid or missing
    if (!isTokenValid) {
      return (
        <div className="space-y-6">
          <Alert variant="destructive" className="mb-6">
            <AlertTitle>Invalid or Expired Link</AlertTitle>
            <AlertDescription>
              The password reset link is invalid or has expired. Please request a new password reset link.
            </AlertDescription>
          </Alert>
          
          <Button 
            onClick={() => navigate("/forgot-password")} 
            className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90"
          >
            Request New Reset Link
          </Button>
          
          <div className="mt-6 text-center">
            <p className="text-gray-400">
              <Link to="/login" className="text-filmflex-primary hover:underline">
                Back to Sign in
              </Link>
            </p>
          </div>
        </div>
      );
    }
    
    // Show success message after password reset
    if (resetSuccess) {
      return (
        <div className="space-y-6">
          <Alert className="bg-green-50 border-green-200 mb-6">
            <AlertTitle className="text-green-800">Password Reset Successful!</AlertTitle>
            <AlertDescription className="text-green-700">
              Your password has been successfully updated. You will be redirected to the login page shortly.
            </AlertDescription>
          </Alert>
          
          <Button 
            onClick={() => navigate("/login")} 
            className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90"
          >
            Go to Login
          </Button>
        </div>
      );
    }
    
    // Show password reset form
    return (
      <>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New Password</FormLabel>
                  <FormControl>
                    <Input 
                      type="password" 
                      placeholder="••••••••" 
                      {...field} 
                      className="bg-filmflex-secondary/50"
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm Password</FormLabel>
                  <FormControl>
                    <Input 
                      type="password" 
                      placeholder="••••••••" 
                      {...field} 
                      className="bg-filmflex-secondary/50"
                      disabled={isLoading}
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
                  Resetting Password...
                </>
              ) : (
                "Reset Password"
              )}
            </Button>
          </form>
        </Form>

        <div className="mt-6 text-center">
          <p className="text-gray-400">
            <Link to="/login" className="text-filmflex-primary hover:underline">
              Back to Sign in
            </Link>
          </p>
        </div>
      </>
    );
  };

  return (
    <AuthLayout 
      title="Create New Password" 
      subtitle="Enter and confirm your new password"
    >
      {renderContent()}
    </AuthLayout>
  );
};

export default ResetPassword;
