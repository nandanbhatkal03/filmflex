import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { bookingsAPI, authAPI, showtimesAPI } from '@/utils/api';
import { 
  CreditCard, 
  Phone, 
  User, 
  Mail, 
  ArrowRight,
  Loader2,
  IndianRupee,
  CheckCircle,
  Wallet,
  Ticket,
  Calendar,
  Clock,
  MapPin,
  Users,
  AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { createRazorpayOrder } from '@/utils/razorpay';

interface BookingDetails {
  movie: string;
  theater: string;
  date: string;
  time: string;
  seats: string[];
  screen: string;
  subtotal: number;
  convenienceFee: number;
  total: number;
}

interface CustomerDetails {
  name: string;
  email: string;
  phone: string;
}

interface BookingInfo {
  showtimeId: string;
  seats: string[];
  lockedUntil: string;
  movieTitle: string;
  theaterName: string;
  date: string;
  time: string;
  screen: number;
  ticketPrice: number;
  totalAmount: number;
}

const Checkout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  
  // State for payment and customer details
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [customerDetails, setCustomerDetails] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [upiId, setUpiId] = useState("");
  const [cardDetails, setCardDetails] = useState({
    number: "",
    expiry: "",
    cvv: "",
    name: ""
  });
  
  // State for booking information
  const [booking, setBooking] = useState<BookingDetails>({
    movie: "",
    theater: "",
    date: "",
    time: "",
    seats: [],
    screen: "",
    subtotal: 0,
    convenienceFee: 0,
    total: 0
  });
  
  const [showtimeId, setShowtimeId] = useState<string>("");
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [offer, setOffer] = useState<any>(null);
  const [discount, setDiscount] = useState(0);
  
  // Get booking details from sessionStorage
  useEffect(() => {
    const bookingInfo = sessionStorage.getItem('bookingInfo');
    
    if (!bookingInfo) {
      setBookingError("Missing booking information. Please select a movie and showtime first.");
      return;
    }
    
    try {
      const parsedBookingInfo = JSON.parse(bookingInfo) as BookingInfo;
      
      if (!parsedBookingInfo.showtimeId || !parsedBookingInfo.seats || parsedBookingInfo.seats.length === 0) {
        setBookingError("Incomplete booking information. Please select seats again.");
        return;
      }
      
      setShowtimeId(parsedBookingInfo.showtimeId);
      
      // Calculate convenience fee (5% of subtotal)
      const subtotal = parsedBookingInfo.seats.length * parsedBookingInfo.ticketPrice;
      const convenienceFee = Math.round(subtotal * 0.05);
      const total = subtotal + convenienceFee;
      
      // Create booking object
      const newBooking: BookingDetails = {
        movie: parsedBookingInfo.movieTitle || "",
        theater: parsedBookingInfo.theaterName || "",
        date: parsedBookingInfo.date || "",
        time: parsedBookingInfo.time || "",
        seats: parsedBookingInfo.seats || [],
        screen: `Screen ${parsedBookingInfo.screen || ''}`,
        subtotal,
        convenienceFee,
        total
      };
      
      setBooking(newBooking);
    } catch (error) {
      console.error('Error parsing booking info:', error);
      setBookingError("Invalid booking information. Please try again.");
    }
  }, []);

  // Apply offers
  useEffect(() => {
    const appliedOffer = localStorage.getItem('appliedOffer');
    if (appliedOffer && booking.subtotal > 0) {
      try {
        const offer = JSON.parse(appliedOffer);
        setOffer(offer);
        
        let discountAmount = 0;
        if (offer.type === "discount") {
          discountAmount = Math.floor((booking.subtotal * offer.discount) / 100);
        } else if (offer.type === "bogo") {
          discountAmount = Math.floor(booking.subtotal / 2);
        }
        
        setDiscount(discountAmount);
        setBooking(prev => ({
          ...prev,
          total: prev.subtotal + prev.convenienceFee - discountAmount
        }));
      } catch (error) {
        console.error('Error parsing applied offer:', error);
      }
    }
  }, [booking.subtotal]);

  // Remove applied offer
  const removeOffer = () => {
    setOffer(null);
    setDiscount(0);
    setBooking(prev => ({
      ...prev,
      total: prev.subtotal + prev.convenienceFee
    }));
    localStorage.removeItem('appliedOffer');
    toast.success("Offer removed successfully!");
  };

  const handlePayment = async () => {
    try {
      setIsProcessing(true);
      
      // Validate customer details
      if (!customerDetails.name || !customerDetails.email || !customerDetails.phone) {
        toast.error("Please fill in all customer details");
        setIsProcessing(false);
        return;
      }
      
      // Validate payment method specific details
      if (paymentMethod === "upi" && !upiId) {
        toast.error("Please enter your UPI ID");
        setIsProcessing(false);
        return;
      } else if (paymentMethod === "card") {
        const { number, expiry, cvv, name } = cardDetails;
        if (!number || !expiry || !cvv || !name) {
          toast.error("Please fill in all card details");
          setIsProcessing(false);
          return;
        }
      }
      
      // Check if we have the booking data
      if (!showtimeId || booking.seats.length === 0) {
        toast.error("Missing booking information");
        setIsProcessing(false);
        return;
      }
      
      // Check if user is logged in
      const user = await authAPI.getCurrentUser();
      if (!user) {
        toast.error("Please log in to complete your booking");
        // Store the current URL to redirect back after login
        sessionStorage.setItem('redirectAfterLogin', location.pathname);
        navigate("/auth/login");
        setIsProcessing(false);
        return;
      }
      
      // Create booking payload
      const bookingPayload = {
        showtimeId: showtimeId,
        seats: booking.seats,
        totalAmount: booking.total,
        customerDetails: {
          name: customerDetails.name,
          email: customerDetails.email,
          phone: customerDetails.phone
        },
        paymentMethod: paymentMethod,
        paymentDetails: paymentMethod === "upi" ? { upiId } : cardDetails,
        status: "pending"
      };
      
      // Create a temporary booking in pending state
      const pendingBooking = await bookingsAPI.createPendingBooking(bookingPayload);
      
      // Prepare booking details for Razorpay
      const bookingDetails = {
        movie: booking.movie,
        customerName: customerDetails.name,
        customerEmail: customerDetails.email,
        customerPhone: customerDetails.phone,
        seats: booking.seats.join(', '),
        theater: booking.theater,
        date: booking.date,
        time: booking.time
      };
      
      // Initialize Razorpay payment
      createRazorpayOrder(
        booking.total,
        bookingDetails,
        async (paymentResponse) => {
          try {
            // On successful payment, update the booking with payment details
            const paymentDetails = {
              paymentId: paymentResponse.razorpay_payment_id,
              orderId: paymentResponse.razorpay_order_id,
              signature: paymentResponse.razorpay_signature
            };
            
            // Update booking with payment details and confirm it
            const response = await bookingsAPI.confirmBooking(pendingBooking.bookingId, paymentDetails);
            
            // Reserve the seats permanently
            await showtimesAPI.reserveSeats(showtimeId, booking.seats);
            
            // Clear the booking info from session storage
            sessionStorage.removeItem('bookingInfo');
            
            // Show success message
            toast.success("Payment successful! Your booking is confirmed.");
            
            // Navigate to booking confirmation
            navigate(`/bookings/${response.bookingId}`, { 
              state: { 
                booking: response,
                isNewBooking: true,
                paymentDetails: paymentDetails
              } 
            });
          } catch (error) {
            console.error("Error confirming booking after payment:", error);
            toast.error("Payment was successful, but there was an issue confirming your booking. Please contact support.");
          } finally {
            setIsProcessing(false);
          }
        },
        () => {
          // On payment cancellation or failure
          toast.error("Payment was cancelled or failed. Please try again.");
          setIsProcessing(false);
          
          // Release the pending booking
          try {
            bookingsAPI.cancelPendingBooking(pendingBooking.bookingId);
          } catch (error) {
            console.error("Error cancelling pending booking:", error);
          }
        }
      );
    } catch (error) {
      console.error("Payment error:", error);
      toast.error("Payment failed. Please try again.");
      
      // Release the locked seats if the booking fails
      try {
        if (showtimeId && booking.seats.length > 0) {
          await showtimesAPI.releaseSeats(showtimeId, booking.seats);
        }
      } catch (releaseError) {
        console.error("Error releasing seats:", releaseError);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Display error if booking information is missing
  if (bookingError) {
    return (
      <div className="bg-filmflex-background min-h-screen py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="bg-filmflex-dark rounded-lg p-8 border border-red-500/30 max-w-md mx-auto">
            <h1 className="text-2xl font-bold text-white mb-4">Booking Error</h1>
            <p className="text-gray-400 mb-6">{bookingError}</p>
            <Button 
              onClick={() => navigate('/movies')} 
              className="bg-filmflex-primary hover:bg-filmflex-primary/90"
            >
              Browse Movies
            </Button>
          </div>
        </div>
      </div>
    );
  }
  
  // Display error message if booking information is missing
  if (bookingError) {
    return (
      <div className="container mx-auto py-16 px-4 flex flex-col items-center justify-center">
        <AlertCircle className="h-16 w-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-white mb-4 text-center">{bookingError}</h1>
        <p className="text-gray-400 mb-8 text-center max-w-md">
          Please go back and select a movie, showtime, and seats before proceeding to checkout.
        </p>
        <Button
          onClick={() => navigate('/movies')}
          className="bg-filmflex-primary hover:bg-filmflex-primary/90"
        >
          Browse Movies
        </Button>
      </div>
    );
  }
  
  return (
    <div className="container mx-auto py-8 px-4">
      <h1 className="text-3xl font-bold text-white mb-8">Checkout</h1>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Customer Details */}
          <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10">
            <h2 className="text-xl font-bold text-white mb-4">Customer Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Full Name</Label>
                <Input
                  id="name"
                  value={customerDetails.name}
                  onChange={(e) => setCustomerDetails({...customerDetails, name: e.target.value})}
                  placeholder="Enter your full name"
                />
                <div>
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    value={customerDetails.name}
                    onChange={(e) => setCustomerDetails({...customerDetails, name: e.target.value})}
                    placeholder="Enter your full name"
                  />
                </div>
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={customerDetails.email}
                    onChange={(e) => setCustomerDetails({...customerDetails, email: e.target.value})}
                    placeholder="Enter your email"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    value={customerDetails.phone}
                    onChange={(e) => setCustomerDetails({...customerDetails, phone: e.target.value})}
                    placeholder="Enter your phone number"
                  />
                </div>
              </div>
            </div>

            {/* Payment Methods */}
            <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10">
              <h2 className="text-xl font-bold text-white mb-4">Payment Method</h2>
              <RadioGroup value={paymentMethod} onValueChange={setPaymentMethod}>
                <div className="flex items-center space-x-2 p-3 rounded-lg border border-white/10 hover:border-filmflex-primary/50 transition-colors">
                  <RadioGroupItem value="razorpay" id="razorpay" />
                  <Label htmlFor="razorpay" className="flex items-center cursor-pointer flex-1">
                    <CreditCard className="h-5 w-5 mr-2 text-filmflex-primary" />
                    Razorpay (Cards, UPI, Wallets)
                  </Label>
                </div>
                
                <div className="flex items-center space-x-2 p-3 rounded-lg border border-white/10 hover:border-filmflex-primary/50 transition-colors">
                  <RadioGroupItem value="upi" id="upi" />
                  <Label htmlFor="upi" className="flex items-center cursor-pointer flex-1">
                    <Phone className="h-5 w-5 mr-2 text-filmflex-primary" />
                    UPI
                  </Label>
                </div>
                
                <div className="flex items-center space-x-2 p-3 rounded-lg border border-white/10 hover:border-filmflex-primary/50 transition-colors">
                  <RadioGroupItem value="card" id="card" />
                  <Label htmlFor="card" className="flex items-center cursor-pointer flex-1">
                    <CreditCard className="h-5 w-5 mr-2 text-filmflex-primary" />
                    Credit/Debit Card
                  </Label>
                </div>
                
                <div className="flex items-center space-x-2 p-3 rounded-lg border border-white/10 hover:border-filmflex-primary/50 transition-colors">
                  <RadioGroupItem value="wallet" id="wallet" />
                  <Label htmlFor="wallet" className="flex items-center cursor-pointer flex-1">
                    <Wallet className="h-5 w-5 mr-2 text-filmflex-primary" />
                    Digital Wallet
                  </Label>
                </div>
              </RadioGroup>

              {/* Payment Method Details */}
              {paymentMethod === "upi" && (
                <div className="mt-4">
                  <Label htmlFor="upi-id">UPI ID</Label>
                  <Input
                    id="upi-id"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@upi"
                  />
                </div>
              )}

              {paymentMethod === "card" && (
                <div className="mt-4 space-y-4">
                  <div>
                    <Label htmlFor="card-number">Card Number</Label>
                    <Input
                      id="card-number"
                      value={cardDetails.number}
                      onChange={(e) => setCardDetails({...cardDetails, number: e.target.value})}
                      placeholder="1234 5678 9012 3456"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="expiry">Expiry Date</Label>
                      <Input
                        id="expiry"
                        value={cardDetails.expiry}
                        onChange={(e) => setCardDetails({...cardDetails, expiry: e.target.value})}
                        placeholder="MM/YY"
                      />
                    </div>
                    <div>
                      <Label htmlFor="cvv">CVV</Label>
                      <Input
                        id="cvv"
                        value={cardDetails.cvv}
                        onChange={(e) => setCardDetails({...cardDetails, cvv: e.target.value})}
                        placeholder="123"
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="card-name">Cardholder Name</Label>
                    <Input
                      id="card-name"
                      value={cardDetails.name}
                      onChange={(e) => setCardDetails({...cardDetails, name: e.target.value})}
                      placeholder="Name on card"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Order Summary */}
          <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10 h-fit">
            <h2 className="text-xl font-bold text-white mb-4">Booking Summary</h2>
            
            <div className="space-y-4 mb-6">
              <div className="flex items-start space-x-3">
                <Ticket className="h-5 w-5 text-filmflex-primary mt-0.5" />
                <div>
                  <p className="font-medium text-white">{booking.movie}</p>
                  <p className="text-sm text-gray-400">{booking.theater}</p>
                </div>
              </div>
              
              <div className="flex items-center space-x-3">
                <Calendar className="h-5 w-5 text-filmflex-primary" />
                <span className="text-gray-300">{booking.date}</span>
              </div>
              
              <div className="flex items-center space-x-3">
                <Clock className="h-5 w-5 text-filmflex-primary" />
                <span className="text-gray-300">{booking.time}</span>
              </div>
              
              <div className="flex items-center space-x-3">
                <MapPin className="h-5 w-5 text-filmflex-primary" />
                <span className="text-gray-300">{booking.screen}</span>
              </div>
              
              <div className="flex items-center space-x-3">
                <Users className="h-5 w-5 text-filmflex-primary" />
                <span className="text-gray-300">
                  Seats: {booking.seats && booking.seats.length > 0 ? booking.seats.join(", ") : ""}
                </span>
              </div>
            </div>
            
            <Separator className="mb-4" />
            
            <div className="space-y-2 mb-4">
              <div className="flex justify-between">
                <span className="text-gray-300">Subtotal</span>
                <span className="flex items-center text-white">
                  <IndianRupee className="h-4 w-4 mr-1" />
                  {booking.subtotal}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-300">Convenience Fee</span>
                <span className="flex items-center text-white">
                  <IndianRupee className="h-4 w-4 mr-1" />
                  {booking.convenienceFee}
                </span>
              </div>
              {offer && discount > 0 && (
                <div className="flex justify-between">
                  <div className="flex items-center">
                    <span className="text-green-400">Discount ({offer.code})</span>
                    <button 
                      onClick={removeOffer}
                      className="ml-2 text-xs text-red-400 hover:text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                  <span className="flex items-center text-green-400">
                    -<IndianRupee className="h-4 w-4 mr-1" />
                    {discount}
                  </span>
                </div>
              )}
            </div>
            
            <Separator className="mb-4" />
            
            <div className="flex justify-between text-lg font-bold">
              <span className="text-white">Total</span>
              <span className="flex items-center text-filmflex-primary">
                <IndianRupee className="h-5 w-5 mr-1" />
                {booking.total}
              </span>
            </div>
            
            <Button 
              className="w-full mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"
              onClick={handlePayment}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                'Pay Now'
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
