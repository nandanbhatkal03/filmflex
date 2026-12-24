import React, { useState, useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { profileAPI, bookingsAPI, apiErrorMessage } from "@/utils/api";
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Calendar,
  CreditCard,
  Bell,
  Shield,
  LogOut,
  IndianRupee,
  Trash2,
  Plus,
  Eye,
  EyeOff,
  Ticket
} from "lucide-react";

const Profile: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState<any>(null);
  const [notifications, setNotifications] = useState({
    booking: true,
    offers: true,
    reminders: false,
    marketing: false
  });
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    location: '',
    dateOfBirth: ''
  });
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Cancellation is allowed up to 2 hours before the show (the server enforces this too)
  const canCancel = (booking: any) =>
    booking.status === 'confirmed' &&
    booking.showtimeId?.startsAt &&
    new Date(booking.showtimeId.startsAt).getTime() - Date.now() >= 2 * 60 * 60 * 1000;

  const handleCancelBooking = async (booking: any) => {
    const ok = window.confirm(
      `Cancel your booking for ${booking.movieId?.title || 'this movie'} (seats ${booking.seats.join(', ')})? You'll get a full refund of ₹${booking.totalAmount}.`
    );
    if (!ok) return;
    try {
      setCancellingId(booking._id);
      const result = await bookingsAPI.cancelBooking(booking._id);
      setBookings((prev) => prev.map((b) => (b._id === booking._id ? { ...b, status: result.booking?.status ?? 'cancelled', refund: result.booking?.refund } : b)));
      toast({ title: 'Booking cancelled', description: result.message });
    } catch (error: any) {
      toast({ title: 'Could not cancel', description: apiErrorMessage(error), variant: 'destructive' });
    } finally {
      setCancellingId(null);
    }
  };
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [bookings, setBookings] = useState<any[]>([]);
  // Define payment methods list as an empty array to avoid undefined errors
  const paymentMethodsList: any[] = [];

  // Fetch profile data from API
  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        setLoading(true);
        const data = await profileAPI.getProfile();
        setProfileData(data);
        setFormData({
          name: data.name || '',
          email: data.email || '',
          phone: data.phone || '',
          location: data.location || '',
          dateOfBirth: data.dateOfBirth ? String(data.dateOfBirth).slice(0, 10) : ''
        });
        
        // Fetch user bookings
        try {
          const bookingsData = await bookingsAPI.getUserBookings();
          setBookings(bookingsData);
        } catch (error) {
          console.error('Error fetching bookings:', error);
        }
      } catch (error) {
        console.error('Error fetching profile data:', error);
        toast({
          title: "Error",
          description: "Failed to load profile data",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchProfileData();
    }
  }, [user, toast]);
  
  // Handle profile update
  const handleProfileUpdate = async () => {
    try {
      setIsUpdating(true);
      await profileAPI.updateProfile(formData);
      toast({
        title: "Success",
        description: "Profile updated successfully",
      });
    } catch (error) {
      console.error('Error updating profile:', error);
      toast({
        title: "Error",
        description: "Failed to update profile",
        variant: "destructive",
      });
    } finally {
      setIsUpdating(false);
    }
  };
  
  // Handle password change
  const handlePasswordChange = async () => {
    try {
      if (passwordData.newPassword !== passwordData.confirmPassword) {
        toast({
          title: "Error",
          description: "New passwords do not match",
          variant: "destructive",
        });
        return;
      }
      
      setIsChangingPassword(true);
      await profileAPI.changePassword({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword
      });
      
      toast({
        title: "Success",
        description: "Password changed successfully",
      });
      
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
    } catch (error) {
      console.error('Error changing password:', error);
      toast({
        title: "Error",
        description: "Failed to change password. Please check your current password.",
        variant: "destructive",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };
  
  if (loading || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-filmflex-primary"></div>
      </div>
    );
  }

  return (
    <div className="container max-w-6xl mx-auto py-6">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Column - User Info */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-white/10 bg-filmflex-dark">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center space-y-4">
                <Avatar className="w-24 h-24">
                  <AvatarImage src={profileData?.profilePicture || ""} />
                  <AvatarFallback className="text-2xl bg-filmflex-primary">
                    {profileData?.name?.charAt(0).toUpperCase() || user?.name?.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="text-xl font-bold">{profileData?.name || user?.name}</h3>
                  <p className="text-gray-400">{profileData?.email || user?.email}</p>
                  <p className="text-sm text-filmflex-primary mt-1">{profileData?.membershipType || "Regular"} Member</p>
                </div>
                <Link to="/logout" className="w-full">
                  <Button variant="outline" className="w-full">
                    <LogOut className="h-4 w-4 mr-2" />
                    Logout
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Stats Card */}
          <Card className="border-white/10 bg-filmflex-dark">
            <CardHeader>
              <CardTitle className="text-lg">Account Stats</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Movies Watched</span>
                  <span className="font-semibold">{profileData?.moviesWatched || 0}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Total Bookings</span>
                  <span className="font-semibold">{profileData?.totalBookings || 0}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Loyalty Points</span>
                  <span className="font-semibold text-filmflex-primary">{profileData?.loyaltyPoints || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Tabs */}
        <div className="lg:col-span-3">
          <Tabs defaultValue="bookings" className="space-y-6">
            <TabsList className="grid grid-cols-2 h-12">
              <TabsTrigger value="bookings">My Bookings</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>

            <TabsContent value="bookings">
              <Card className="border-white/10 bg-filmflex-dark">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Ticket className="h-5 w-5 text-filmflex-primary" />
                    <span>Booking History</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {bookings.length > 0 ? (
                      bookings.map((booking) => (
                        <div key={booking._id} className="p-4 border border-white/10 rounded-lg mb-4">
                          <div className="flex justify-between items-start">
                            <div>
                              <h4 className="font-semibold text-white">{booking.movieId?.title || 'Movie'}</h4>
                              <p className="text-sm text-gray-400">{booking.theaterId?.name || 'Theater'}</p>
                              <p className="text-sm text-gray-400">
                                {booking.showtimeId?.date
                                  ? new Date(`${booking.showtimeId.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
                                  : ''} • {booking.showtimeId?.time}
                              </p>
                              <p className="text-sm text-filmflex-primary">Seats: {booking.seats.join(', ')}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold flex items-center">
                                <IndianRupee className="h-4 w-4 mr-1" />
                                {booking.totalAmount}
                              </p>
                              <span className={`text-xs ${booking.status === 'confirmed' ? 'bg-green-500/20 text-green-500' : booking.status === 'cancelled' ? 'bg-red-500/20 text-red-500' : 'bg-yellow-500/20 text-yellow-500'} px-2 py-1 rounded`}>
                                {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                              </span>
                              {booking.refund?.status && (
                                <p className="text-xs text-gray-400 mt-1">
                                  Refund {booking.refund.status === 'failed' ? 'pending (our team will process it)' : booking.refund.status}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-white/5">
                            <Link to={`/confirmation/${booking.confirmationCode}`} className="text-sm text-filmflex-primary hover:underline">
                              View ticket ({booking.confirmationCode})
                            </Link>
                            {canCancel(booking) && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="ml-auto border-red-500/40 text-red-400 hover:bg-red-500/10"
                                disabled={cancellingId === booking._id}
                                onClick={() => handleCancelBooking(booking)}
                              >
                                {cancellingId === booking._id ? 'Cancelling...' : 'Cancel booking'}
                              </Button>
                            )}
                            {booking.status === 'confirmed' && !canCancel(booking) && new Date(booking.showtimeId?.startsAt) > new Date() && (
                              <span className="ml-auto text-xs text-gray-500">Cancellation closes 2 hours before the show</span>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-6">
                        <p className="text-gray-400">No bookings to show.</p>
                        <Link to="/movies">
                          <Button className="mt-4 bg-filmflex-primary hover:bg-filmflex-primary/90">
                            Book Tickets
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="settings">
              <div className="space-y-6">
                {/* Personal Information */}
                <Card className="border-white/10 bg-filmflex-dark">
                  <CardHeader>
                    <div className="flex items-center space-x-2">
                      <User className="h-5 w-5 text-filmflex-primary" />
                      <CardTitle>Personal Information</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="name">Full Name</Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
                          <Input 
                            id="name" 
                            value={formData.name}
                            onChange={(e) => setFormData({...formData, name: e.target.value})}
                            className="pl-10 bg-filmflex-secondary/50"
                          />
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
                          <Input 
                            id="email" 
                            value={formData.email}
                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                            className="pl-10 bg-filmflex-secondary/50"
                          />
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="phone">Phone Number</Label>
                        <div className="relative">
                          <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
                          <Input 
                            id="phone" 
                            value={formData.phone}
                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                            placeholder="+91 98765 43210" 
                            className="pl-10 bg-filmflex-secondary/50"
                          />
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="location">Location</Label>
                        <div className="relative">
                          <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
                          <Input 
                            id="location" 
                            value={formData.location}
                            onChange={(e) => setFormData({...formData, location: e.target.value})}
                            placeholder="Karwar, Karnataka"
                            className="pl-10 bg-filmflex-secondary/50"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="dateOfBirth">Date of Birth <span className="text-gray-500">(optional)</span></Label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
                          <Input
                            id="dateOfBirth"
                            type="date"
                            max={new Date().toISOString().slice(0, 10)}
                            value={formData.dateOfBirth}
                            onChange={(e) => setFormData({...formData, dateOfBirth: e.target.value})}
                            className="pl-10 bg-filmflex-secondary/50"
                          />
                        </div>
                        <p className="text-xs text-gray-500">Used only for anonymous audience statistics.</p>
                      </div>
                    </div>
                    
                    <Button 
                      className="bg-filmflex-primary hover:bg-filmflex-primary/90 mt-4"
                      onClick={handleProfileUpdate}
                      disabled={isUpdating}
                    >
                      {isUpdating ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </CardContent>
                </Card>

                {/* Notifications */}
                <Card className="border-white/10 bg-filmflex-dark">
                  <CardHeader>
                    <div className="flex items-center space-x-2">
                      <Bell className="h-5 w-5 text-filmflex-primary" />
                      <CardTitle>Notification Settings</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">Booking Confirmations</p>
                          <p className="text-sm text-gray-400">Get notified about booking confirmations</p>
                        </div>
                        <Switch 
                          checked={notifications.booking}
                          onCheckedChange={(checked) => setNotifications(prev => ({ ...prev, booking: checked }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">Special Offers</p>
                          <p className="text-sm text-gray-400">Receive updates about deals and discounts</p>
                        </div>
                        <Switch 
                          checked={notifications.offers}
                          onCheckedChange={(checked) => setNotifications(prev => ({ ...prev, offers: checked }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">Show Reminders</p>
                          <p className="text-sm text-gray-400">Get reminded before your shows</p>
                        </div>
                        <Switch 
                          checked={notifications.reminders}
                          onCheckedChange={(checked) => setNotifications(prev => ({ ...prev, reminders: checked }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">Marketing Communications</p>
                          <p className="text-sm text-gray-400">Receive promotional emails</p>
                        </div>
                        <Switch 
                          checked={notifications.marketing}
                          onCheckedChange={(checked) => setNotifications(prev => ({ ...prev, marketing: checked }))}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Payment Methods */}
                <Card className="border-white/10 bg-filmflex-dark">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <CreditCard className="h-5 w-5 text-filmflex-primary" />
                        <CardTitle>Payment Methods</CardTitle>
                      </div>
                      <Button size="sm" className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                        <Plus className="h-4 w-4 mr-2" />
                        Add Method
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {paymentMethodsList && paymentMethodsList.length > 0 ? (
                        paymentMethodsList.map((method, index) => (
                          <div key={index} className="p-3 border border-white/10 rounded-lg flex justify-between items-center">
                            <div className="flex items-center space-x-3">
                              <CreditCard className="h-5 w-5 text-filmflex-primary" />
                              <div>
                                <p className="font-medium">{method.cardName || 'Card'}</p>
                                <p className="text-sm text-gray-400">**** **** **** {method.lastFour || '1234'}</p>
                              </div>
                            </div>
                            <Button variant="ghost" size="sm">
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-6">
                          <div className="flex justify-center mb-4">
                            <CreditCard className="h-12 w-12 text-gray-400" />
                          </div>
                          <p className="text-gray-400">No payment methods available</p>
                          <Button className="mt-4 bg-filmflex-primary hover:bg-filmflex-primary/90">
                            Add Payment Method
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Privacy & Security */}
                <Card className="border-white/10 bg-filmflex-dark">
                  <CardHeader>
                    <div className="flex items-center space-x-2">
                      <Shield className="h-5 w-5 text-filmflex-primary" />
                      <CardTitle>Privacy & Security</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="current-password">Current Password</Label>
                        <div className="relative">
                          <Input 
                            id="current-password" 
                            type={showPassword ? "text" : "password"}
                            placeholder="Enter current password"
                            className="pr-10 bg-filmflex-secondary/50"
                            value={passwordData.currentPassword}
                            onChange={(e) => setPasswordData({...passwordData, currentPassword: e.target.value})}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="absolute right-2 top-1/2 transform -translate-y-1/2"
                            onClick={() => setShowPassword(!showPassword)}
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="new-password">New Password</Label>
                        <Input 
                          id="new-password" 
                          type="password"
                          placeholder="Enter new password"
                          className="bg-filmflex-secondary/50"
                          value={passwordData.newPassword}
                          onChange={(e) => setPasswordData({...passwordData, newPassword: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label htmlFor="confirm-password">Confirm New Password</Label>
                        <Input 
                          id="confirm-password" 
                          type="password"
                          placeholder="Confirm new password"
                          className="bg-filmflex-secondary/50"
                          value={passwordData.confirmPassword}
                          onChange={(e) => setPasswordData({...passwordData, confirmPassword: e.target.value})}
                        />
                      </div>
                      <Button 
                        className="bg-filmflex-primary hover:bg-filmflex-primary/90"
                        onClick={handlePasswordChange}
                        disabled={isChangingPassword}
                      >
                        {isChangingPassword ? 'Updating...' : 'Update Password'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

export default Profile;
