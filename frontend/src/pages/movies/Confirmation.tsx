
import React, { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  CheckCircle,
  Calendar,
  Clock,
  MapPin,
  Download,
  Share2,
  IndianRupee,
  Loader,
  AlertCircle
} from "lucide-react";
import { bookingsAPI } from "@/utils/api";
import { format } from "date-fns";
import { toast } from "sonner";

interface BookingData {
  _id: string;
  confirmationCode: string;
  seats: string[];
  totalAmount: number;
  subtotal: number;
  convenienceFee: number;
  discount: number;
  promoCode?: string | null;
  refund?: { status?: string };
  status: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  movieId: {
    _id: string;
    title: string;
    posterUrl: string;
  };
  theaterId: {
    _id: string;
    name: string;
    location: string;
  };
  showtimeId: {
    _id: string;
    date: string;
    time: string;
    screen: string;
  };
  createdAt: string;
}

const Confirmation: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingData | null>(null);
  
  useEffect(() => {
    // Scroll to top
    window.scrollTo(0, 0);
    
    const fetchBooking = async () => {
      try {
        setLoading(true);
        if (!id) {
          setError("Booking ID is missing");
          return;
        }
        
        const data = await bookingsAPI.getBookingByConfirmationCode(id);
        setBooking(data);
      } catch (error) {
        console.error("Error fetching booking:", error);
        setError("Failed to load booking details. Please try again.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchBooking();
  }, [id]);
  
  // Generate QR code URL with booking confirmation code
  const getQRCodeUrl = (code: string) => {
    return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BookingID:${code}`;
  };
  
  // Format date from ISO string
  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM dd, yyyy');
    } catch (error) {
      return dateString;
    }
  };
  
  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="flex flex-col items-center">
          <Loader className="h-8 w-8 animate-spin text-filmflex-primary mb-4" />
          <p className="text-gray-400">Loading booking details...</p>
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="max-w-2xl mx-auto p-8 text-center">
        <div className="mb-4 inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-500/20 text-red-500">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Booking Not Found</h1>
        <p className="text-gray-400 mb-8">
          {error || "We couldn't find the booking you're looking for."}
        </p>
        <Button asChild className="bg-filmflex-primary hover:bg-filmflex-primary/90">
          <Link to="/">Return to Home</Link>
        </Button>
      </div>
    );
  }

  const isConfirmed = booking.status === 'confirmed';

  const shareBooking = async () => {
    const text = `My FilmFlex booking: ${booking.movieId.title}, ${formatDate(booking.showtimeId.date)} at ${booking.showtimeId.time} (${booking.confirmationCode})`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'FilmFlex booking', text });
      } else {
        await navigator.clipboard.writeText(text);
        toast.success('Booking details copied to the clipboard');
      }
    } catch {
      /* the share sheet was closed */
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="p-8 text-center">
        {isConfirmed ? (
          <>
            <div className="mb-4 inline-flex items-center justify-center w-16 h-16 rounded-full bg-filmflex-primary/20 text-filmflex-primary">
              <CheckCircle className="h-8 w-8" />
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">Booking Confirmed!</h1>
            <p className="text-gray-400 mb-8">
              Your tickets have been booked successfully. A confirmation has been sent to {booking.customerEmail}.
            </p>
            <div className="flex justify-center gap-4 mb-8 print:hidden">
              <Button variant="outline" className="flex gap-2" onClick={() => window.print()}>
                <Download className="h-4 w-4" /> Download Ticket
              </Button>
              <Button variant="outline" className="flex gap-2" onClick={shareBooking}>
                <Share2 className="h-4 w-4" /> Share
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-4 inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-500/20 text-red-500">
              <AlertCircle className="h-8 w-8" />
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">
              Booking {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
            </h1>
            <p className="text-gray-400 mb-8">
              {booking.status === 'cancelled'
                ? 'This booking was cancelled. If you paid, a full refund has been requested and usually arrives in 5-10 working days.'
                : 'This booking is not active.'}
            </p>
          </>
        )}
      </div>
      
      <div className="bg-filmflex-dark rounded-lg border border-white/10 overflow-hidden mb-8">
        <div className="p-6 border-b border-white/10">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-white">{booking.movieId.title}</h2>
            <span className="text-sm text-gray-400">Booking ID: {booking.confirmationCode}</span>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-400">Date & Time</p>
              <p className="flex items-center text-white">
                <Calendar className="h-4 w-4 mr-2 text-filmflex-primary" />
                {formatDate(booking.showtimeId.date)}
                <span className="mx-2">•</span>
                <Clock className="h-4 w-4 mr-2 text-filmflex-primary" />
                {booking.showtimeId.time}
              </p>
            </div>
            
            <div>
              <p className="text-sm text-gray-400">Theater</p>
              <p className="flex items-start text-white">
                <MapPin className="h-4 w-4 mr-2 text-filmflex-primary mt-0.5" />
                <span>
                  <span className="font-medium">{booking.theaterId.name}</span>
                  <br />
                  <span className="text-sm text-gray-400">{booking.theaterId.location}</span>
                  <br />
                  <span className="text-sm">Screen {booking.showtimeId.screen}</span>
                </span>
              </p>
            </div>
            
            <div>
              <p className="text-sm text-gray-400">Seats</p>
              <div className="flex flex-wrap gap-2 mt-1">
                {booking.seats.map((seat) => (
                  <span 
                    key={seat}
                    className="inline-block px-3 py-1 rounded-full bg-filmflex-primary/20 text-filmflex-primary text-sm"
                  >
                    {seat}
                  </span>
                ))}
              </div>
            </div>
          </div>
          
          <div className="flex flex-col items-center justify-center p-4 border border-dashed border-white/20 rounded-lg">
            <p className="text-sm text-gray-400 mb-4">Show this QR code at the entrance</p>
            <img 
              src={getQRCodeUrl(booking.confirmationCode)} 
              alt="QR Code" 
              className="w-32 h-32 mb-2"
            />
            <p className="text-xs text-gray-500">{booking.confirmationCode}</p>
          </div>
        </div>
        
        <div className="bg-filmflex-primary/5 border-t border-white/10 p-6 space-y-2">
          <div className="flex items-center justify-between text-sm text-gray-400">
            <span>Tickets ({booking.seats.length})</span>
            <span>₹{booking.subtotal?.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex items-center justify-between text-sm text-gray-400">
            <span>Convenience fee (5%)</span>
            <span>₹{booking.convenienceFee?.toLocaleString('en-IN')}</span>
          </div>
          {booking.discount > 0 && (
            <div className="flex items-center justify-between text-sm text-green-400">
              <span>Discount ({booking.promoCode})</span>
              <span>-₹{booking.discount.toLocaleString('en-IN')}</span>
            </div>
          )}
          <div className="flex items-center justify-between pt-2">
            <span className="text-gray-300">{isConfirmed ? 'Total Amount Paid' : 'Total Amount'}</span>
            <span className="text-lg font-bold text-filmflex-primary flex items-center">
              <IndianRupee className="h-4 w-4 mr-1" />
              {booking.totalAmount.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>
      
      <div className="text-center space-y-4">
        <h3 className="text-lg font-medium text-white">What's Next?</h3>
        <p className="text-gray-400">
          Arrive at least 15 minutes before showtime. Present your QR code at the counter to collect your tickets.
        </p>
        <Button asChild className="bg-filmflex-primary hover:bg-filmflex-primary/90">
          <Link to="/">Book Another Movie</Link>
        </Button>
      </div>
    </div>
  );
};

export default Confirmation;
