import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Settings as SettingsIcon, IndianRupee, AlertTriangle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { adminSettingsAPI, authAPI } from "@/utils/api";
import { CONVENIENCE_FEE_PERCENT } from "@/utils/pricing";

const Settings: React.FC = () => {
  const { toast } = useToast();
  
  // Loading and error states
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  
  // Site Settings
  const [siteName, setSiteName] = useState("FilmFlex");
  const [siteDescription, setSiteDescription] = useState("Your premier movie ticket booking service");
  const [contactEmail, setContactEmail] = useState("contact@filmflex.com");
  const [supportPhone, setSupportPhone] = useState("+1 (555) 123-4567");
  
  // Feature Toggles
  const [featureToggles, setFeatureToggles] = useState({
    onlineBooking: true,
    guestCheckout: true,
    showTrailers: true,
    reviewsEnabled: true,
    membershipProgram: true,
    specialOffers: true,
    automaticEmails: true,
  });
  
  // Notification Settings
  const [notificationSettings, setNotificationSettings] = useState({
    bookingConfirmations: true,
    reminders: true,
    specialOffers: false,
    newsletters: false,
    systemUpdates: true,
  });
  
  // Email Settings
  const [emailSettings, setEmailSettings] = useState({
    senderEmail: "notifications@filmflex.com",
    emailFooter: "© 2023 FilmFlex - Your premier movie ticket booking service. All rights reserved."
  });
  
  // Payment Settings
  const [paymentSettings, setPaymentSettings] = useState({
    currency: "INR",
    convenienceFeePercent: CONVENIENCE_FEE_PERCENT
  });
  
  // Fetch settings from the backend
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        setIsLoading(true);
        
        // The admin session cookie is HttpOnly; the stored admin profile says whether one exists (the API re-checks).
        const adminSession = authAPI.getCurrentAdmin();
        if (!adminSession) {
          setError("You must be logged in as an admin to access settings.");
          toast({
            title: "Authentication required",
            description: "Please log in as an admin to access settings.",
            variant: "destructive"
          });
          return;
        }
        
        const data = await adminSettingsAPI.getAll();
        
        // Update state with fetched settings
        if (data) {
          // General settings
          setSiteName(data.siteName || "FilmFlex");
          setSiteDescription(data.siteDescription || "Your premier movie ticket booking service");
          setContactEmail(data.contactEmail || "contact@filmflex.com");
          setSupportPhone(data.supportPhone || "+1 (555) 123-4567");
          
          // Feature toggles
          if (data.featureToggles) {
            setFeatureToggles({
              ...featureToggles,
              ...data.featureToggles
            });
          }
          
          // Notification settings
          if (data.notificationSettings) {
            setNotificationSettings({
              ...notificationSettings,
              ...data.notificationSettings
            });
          }
          
          // Email settings
          if (data.emailSettings) {
            setEmailSettings({
              ...emailSettings,
              ...data.emailSettings
            });
          }
          
          // Payment settings
          if (data.paymentSettings) {
            setPaymentSettings({
              ...paymentSettings,
              ...data.paymentSettings
            });
          }
          
          setError("");
        }
      } catch (err: any) {
        console.error("Error fetching settings:", err);
        if (err?.response?.status === 401) {
          setError("You are not authorized to access settings. Please log in as an admin.");
          toast({
            title: "Authentication failed",
            description: "You are not authorized to access settings.",
            variant: "destructive"
          });
        } else {
          setError("Failed to load settings. Please try again.");
          toast({
            title: "Failed to load settings",
            description: "There was an error loading the settings. Please try again.",
            variant: "destructive"
          });
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchSettings();
  }, []);
  
  // Handle feature toggle changes
  const handleFeatureToggle = (feature: keyof typeof featureToggles) => {
    setFeatureToggles({
      ...featureToggles,
      [feature]: !featureToggles[feature],
    });
  };
  
  // Handle notification toggle changes
  const handleNotificationToggle = (setting: keyof typeof notificationSettings) => {
    setNotificationSettings({
      ...notificationSettings,
      [setting]: !notificationSettings[setting],
    });
  };

  const handleSaveSettings = async (section: string) => {
    try {
      // Different API calls based on the section being saved
      if (section === 'General') {
        await adminSettingsAPI.updateGeneralSettings({
          siteName,
          siteDescription,
          contactEmail,
          supportPhone
        });
      } else if (section === 'Feature') {
        await adminSettingsAPI.updateFeatureToggles(featureToggles);
      } else if (section === 'Notification') {
        await adminSettingsAPI.updateNotificationSettings({
          notificationSettings,
          emailSettings
        });
      }
      
      toast({
        title: `${section} settings saved`,
        description: "Your changes have been applied successfully",
      });
    } catch (err: any) {
      console.error(`Error saving ${section} settings:`, err);
      toast({
        title: `Failed to save ${section} settings`,
        description: err?.response?.data?.message || "An error occurred while saving settings",
        variant: "destructive"
      });
    }
  };
  
  const handleResetSettings = async () => {
    try {
      if (confirm("Are you sure you want to reset all settings to default values? This action cannot be undone.")) {
        await adminSettingsAPI.resetSettings();
        
        // Refresh settings from the backend
        const data = await adminSettingsAPI.getAll();
        
        // Update state with default settings
        if (data) {
          setSiteName(data.siteName);
          setSiteDescription(data.siteDescription);
          setContactEmail(data.contactEmail);
          setSupportPhone(data.supportPhone);
          setFeatureToggles(data.featureToggles);
          setNotificationSettings(data.notificationSettings);
          setEmailSettings(data.emailSettings);
          setPaymentSettings(data.paymentSettings);
        }
        
        toast({
          title: "Settings reset",
          description: "All settings have been reset to their default values",
        });
      }
    } catch (err: any) {
      console.error("Error resetting settings:", err);
      toast({
        title: "Failed to reset settings",
        description: err?.response?.data?.message || "An error occurred while resetting settings",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <SettingsIcon className="h-6 w-6 mr-2 text-filmflex-primary" />
          <h1 className="text-2xl font-bold text-white">System Settings</h1>
        </div>
        <Button 
          variant="outline" 
          className="text-red-500 border-red-500 hover:bg-red-500/10"
          onClick={handleResetSettings}
        >
          Reset to Defaults
        </Button>
      </div>
      
      {error && (
        <div className="bg-red-500/20 border border-red-500 text-white p-4 rounded-md">
          <p className="flex items-center">
            <AlertTriangle className="h-4 w-4 mr-2" />
            {error}
          </p>
        </div>
      )}
      
      {isLoading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary" />
          <span className="ml-3 text-lg">Loading settings...</span>
        </div>
      ) : (
      
      <Tabs defaultValue="general">
        <TabsList className="grid grid-cols-4 max-w-md mb-6">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="features">Features</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="payment">Payment</TabsTrigger>
        </TabsList>
        
        {/* General Settings */}
        <TabsContent value="general">
          <Card className="bg-filmflex-dark border-white/10">
            <CardHeader>
              <CardTitle className="text-lg font-medium text-white">
                General Settings
              </CardTitle>
              <CardDescription className="text-gray-400">
                Manage your site information and basic configurations
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <h3 className="text-md font-medium text-white">Site Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="site-name">Site Name</Label>
                    <Input
                      id="site-name"
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                      className="bg-filmflex-secondary/50"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contact-email">Contact Email</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="bg-filmflex-secondary/50"
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="site-description">Site Description</Label>
                    <Textarea
                      id="site-description"
                      value={siteDescription}
                      onChange={(e) => setSiteDescription(e.target.value)}
                      className="bg-filmflex-secondary/50"
                      rows={3}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="support-phone">Support Phone</Label>
                    <Input
                      id="support-phone"
                      value={supportPhone}
                      onChange={(e) => setSupportPhone(e.target.value)}
                      className="bg-filmflex-secondary/50"
                    />
                  </div>
                </div>
              </div>
              
              <Separator className="bg-white/10" />
              
              <div className="space-y-4">
                <h3 className="text-md font-medium text-white">Regional Settings</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="time-zone">Default Time Zone</Label>
                    <select
                      id="time-zone"
                      className="w-full h-10 px-3 py-2 rounded-md bg-filmflex-secondary/50 border border-white/10 text-white"
                      value="IST"
                      disabled
                    >
                      <option value="IST">IST (Indian Standard Time)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="currency">Default Currency</Label>
                    <select
                      id="currency"
                      className="w-full h-10 px-3 py-2 rounded-md bg-filmflex-secondary/50 border border-white/10 text-white"
                      value="INR"
                      disabled
                    >
                      <option value="INR">INR (Indian Rupee)</option>
                    </select>
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter className="border-t border-white/10 pt-6">
              <Button 
                className="bg-filmflex-primary hover:bg-filmflex-primary/90"
                onClick={() => handleSaveSettings("General")}
              >
                Save General Settings
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
        
        {/* Feature Toggles */}
        <TabsContent value="features">
          <Card className="bg-filmflex-dark border-white/10">
            <CardHeader>
              <CardTitle className="text-lg font-medium text-white">
                Feature Management
              </CardTitle>
              <CardDescription className="text-gray-400">
                Enable or disable system features
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {[
                  { id: "onlineBooking", label: "Online Booking", description: "Allow users to book tickets online" },
                  { id: "guestCheckout", label: "Guest Checkout", description: "Allow users to book without an account" },
                  { id: "showTrailers", label: "Show Trailers", description: "Display movie trailers on movie detail pages" },
                  { id: "reviewsEnabled", label: "User Reviews", description: "Enable user reviews and ratings for movies" },
                  { id: "membershipProgram", label: "Membership Program", description: "Enable loyalty program for regular customers" },
                  { id: "specialOffers", label: "Special Offers", description: "Display special offers and discounts" },
                  { id: "automaticEmails", label: "Automatic Emails", description: "Send automatic emails for bookings and reminders" },
                ].map((feature) => (
                  <div key={feature.id} className="flex items-center justify-between">
                    <div className="space-y-1">
                      <Label htmlFor={feature.id} className="text-white">
                        {feature.label}
                      </Label>
                      <p className="text-gray-400 text-sm">
                        {feature.description}
                      </p>
                    </div>
                    <Switch
                      id={feature.id}
                      checked={featureToggles[feature.id as keyof typeof featureToggles]}
                      onCheckedChange={() => handleFeatureToggle(feature.id as keyof typeof featureToggles)}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
            <CardFooter className="border-t border-white/10 pt-6">
              <Button 
                className="bg-filmflex-primary hover:bg-filmflex-primary/90"
                onClick={() => handleSaveSettings("Feature")}
              >
                Save Feature Settings
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
        
        {/* Notification Settings */}
        <TabsContent value="notifications">
          <Card className="bg-filmflex-dark border-white/10">
            <CardHeader>
              <CardTitle className="text-lg font-medium text-white">
                Notification Settings
              </CardTitle>
              <CardDescription className="text-gray-400">
                Configure system notifications and alerts
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="space-y-4">
                  <h3 className="text-md font-medium text-white">Email Notifications</h3>
                  
                  {[
                    { id: "bookingConfirmations", label: "Booking Confirmations", description: "Send confirmation emails for all bookings" },
                    { id: "reminders", label: "Show Reminders", description: "Send reminder emails before scheduled shows" },
                    { id: "specialOffers", label: "Special Offers", description: "Send promotional emails about special offers" },
                    { id: "newsletters", label: "Newsletters", description: "Send regular newsletters about new releases" },
                    { id: "systemUpdates", label: "System Updates", description: "Send emails about system maintenance or updates" },
                  ].map((notification) => (
                    <div key={notification.id} className="flex items-center justify-between">
                      <div className="space-y-1">
                        <Label htmlFor={notification.id} className="text-white">
                          {notification.label}
                        </Label>
                        <p className="text-gray-400 text-sm">
                          {notification.description}
                        </p>
                      </div>
                      <Switch
                        id={notification.id}
                        checked={notificationSettings[notification.id as keyof typeof notificationSettings]}
                        onCheckedChange={() => handleNotificationToggle(notification.id as keyof typeof notificationSettings)}
                      />
                    </div>
                  ))}
                </div>
                
                <Separator className="bg-white/10" />
                
                <div className="space-y-4">
                  <h3 className="text-md font-medium text-white">Email Settings</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="sender-email">Sender Email Address</Label>
                      <Input
                        id="sender-email"
                        type="email"
                        value={emailSettings.senderEmail}
                        onChange={(e) => setEmailSettings({...emailSettings, senderEmail: e.target.value})}
                        className="bg-filmflex-secondary/50"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email-template">Email Footer Text</Label>
                      <Textarea
                        id="email-template"
                        value={emailSettings.emailFooter}
                        onChange={(e) => setEmailSettings({...emailSettings, emailFooter: e.target.value})}
                        className="bg-filmflex-secondary/50"
                        rows={2}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter className="border-t border-white/10 pt-6">
              <Button 
                className="bg-filmflex-primary hover:bg-filmflex-primary/90"
                onClick={() => handleSaveSettings("Notification")}
              >
                Save Notification Settings
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
        
        {/* Payment Settings */}
        <TabsContent value="payment">
          <Card className="bg-filmflex-dark border-white/10">
            <CardHeader>
              <CardTitle className="text-lg font-medium text-white">
                Payment Settings
              </CardTitle>
              <CardDescription className="text-gray-400">
                How customers are charged. These values are fixed on the server.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Currency</Label>
                    <div className="flex items-center gap-2 rounded-md bg-filmflex-secondary/50 px-3 py-2 text-white">
                      <IndianRupee className="h-4 w-4 text-muted-foreground" />
                      {paymentSettings.currency || "INR"}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Convenience Fee</Label>
                    <div className="rounded-md bg-filmflex-secondary/50 px-3 py-2 text-white">
                      {paymentSettings.convenienceFeePercent ?? CONVENIENCE_FEE_PERCENT}% of the ticket subtotal
                    </div>
                  </div>
                </div>

                <Separator className="bg-white/10" />

                <div className="space-y-2 text-sm text-gray-400">
                  <h3 className="text-md font-medium text-white">How the total is calculated</h3>
                  <p>Subtotal = ticket price × number of seats</p>
                  <p>Convenience fee = {paymentSettings.convenienceFeePercent ?? CONVENIENCE_FEE_PERCENT}% of the subtotal, rounded to the nearest rupee</p>
                  <p>Total = subtotal + convenience fee − promo discount (if any). No separate tax is added.</p>
                  <p>Payments go through Stripe Checkout in test mode and are confirmed by Stripe's signed webhook. Refunds for cancellations are issued in full.</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      )}
    </div>
  );
};

export default Settings;
