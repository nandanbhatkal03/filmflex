
import React, { useState } from "react";
import { Link } from "react-router-dom";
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
import { zodResolver } from "@/lib/zodResolver";
import { z } from "zod";
import AuthLayout from "@/components/auth/AuthLayout";
import { useToast } from "@/hooks/use-toast";
import { passwordResetAPI } from "@/utils/api";
import { Loader2 } from "lucide-react";

const forgotSchema = z.object({
  email: z.string().email("Please enter a valid email"),
});

type ForgotValues = z.infer<typeof forgotSchema>;

const ForgotPassword: React.FC = () => {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  
  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: {
      email: "",
    },
  });

  const onSubmit = async (values: ForgotValues) => {
    try {
      setIsLoading(true);
      await passwordResetAPI.forgotPassword(values.email);
      setEmailSent(true);
      toast({
        title: "Reset email sent",
        description: "Check your inbox for the reset link",
        variant: "default",
      });
    } catch (error) {
      console.error('Password reset error:', error);
      toast({
        title: "Error",
        description: "There was a problem sending the reset email. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout 
      title="Reset Your Password" 
      subtitle="Enter your email to receive a password reset link"
    >
      {emailSent ? (
        <div className="text-center space-y-4">
          <div className="p-4 bg-green-100 rounded-md">
            <h3 className="font-medium text-green-800 mb-2">Email Sent!</h3>
            <p className="text-green-700">
              We've sent a password reset link to your email address. Please check your inbox and follow the instructions.
            </p>
          </div>
          <p className="text-sm text-gray-400">
            If you don't see the email, check your spam folder or try again in a few minutes.
          </p>
          <Button 
            onClick={() => setEmailSent(false)}
            variant="outline"
            className="mt-4"
          >
            Try again with a different email
          </Button>
          <div className="mt-4">
            <Link to="/login" className="text-filmflex-primary-text underline underline-offset-2 hover:decoration-2">
              Back to Sign in
            </Link>
          </div>
        </div>
      ) : (
        <>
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
                        placeholder="name@example.com" 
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
                    Sending...
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </Button>
            </form>
          </Form>

          <div className="mt-6 text-center">
            <p className="text-gray-400">
              Remember your password?{" "}
              <Link to="/login" className="text-filmflex-primary-text underline underline-offset-2 hover:decoration-2">
                Back to Sign in
              </Link>
            </p>
          </div>
        </>
      )}
    </AuthLayout>
  );
};

export default ForgotPassword;
