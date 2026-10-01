
import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import SeatGrid from "@/components/booking/SeatGrid";
import { showtimesAPI } from "@/utils/api";
import {
  Calendar,
  Clock,
  ArrowRight,
  Users,
  IndianRupee,
  Loader2
} from "lucide-react";

interface ShowtimeData {
  _id: string;
  movieId: {
    _id: string;
    title: string;
    posterUrl: string;
    backdropUrl?: string;
    duration: number;
    genre: string[];
    releaseDate: string;
    description: string;
  };
  theaterId: {
    _id: string;
    name: string;
    location: string;
    screens: number;
  };
  date: string;
  time: string;
  screen: string | number; // Allow both string and number
  price: string | number; // Allow both string and number
  totalSeats: number;
  availableSeats: number;
  seatLayout?: any;
  reservedSeats?: string[];
  lockedSeats?: any[];
}

const SeatSelection: React.FC = () => {
  const { id } = useParams<{ id: string }>(); // This is the movie ID
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [showtime, setShowtime] = useState<ShowtimeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lockedSeats, setLockedSeats] = useState<string[]>([]);
  
  // Get the showtime ID from URL query parameters
  const queryParams = new URLSearchParams(location.search);
  const showtimeId = queryParams.get('showtimeId');
  
  // Debug logging to see the exact showtime ID
  console.log('SeatSelection - Showtime ID from URL:', showtimeId);
  
  // Fetch showtime data
  useEffect(() => {
    const fetchShowtime = async () => {
      if (!showtimeId) {
        setError('No showtime selected. Please go back and select a showtime.');
        setLoading(false);
        return;
      }
      
      try {
        setLoading(true);
        setError(null);
        const data = await showtimesAPI.getById(showtimeId);
        setShowtime(data);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching showtime:', error);
        setError('Failed to load showtime details. Please try again.');
        setLoading(false);
      }
    };
    
    fetchShowtime();
  }, [showtimeId]);
  
  // Lock selected seats when proceeding to checkout
  const lockSelectedSeats = async () => {
    if (!showtimeId || selectedSeats.length === 0) return;
    
    try {
      console.log('Attempting to lock seats:', { showtimeId, selectedSeats });
      
      // First check if the showtime exists and seats are available
      const currentLayout = await showtimesAPI.getSeatLayout(showtimeId);
      console.log('Current seat layout:', currentLayout);
      
      // Verify selected seats are available
      const unavailableSeats = [];
      selectedSeats.forEach(seatId => {
        // Find the seat in the layout
        let seatFound = false;
        let seatStatus = 'unknown';
        
        // Search through the layout to find the seat
        Object.keys(currentLayout.seatLayout).forEach(row => {
          Object.keys(currentLayout.seatLayout[row]).forEach(seatNum => {
            const seat = currentLayout.seatLayout[row][seatNum];
            if (seat.id === seatId) {
              seatFound = true;
              seatStatus = seat.status;
              if (seat.status !== 'available') {
                unavailableSeats.push(seatId);
              }
            }
          });
        });
        
        if (!seatFound) {
          console.warn(`Seat ${seatId} not found in layout`);
          unavailableSeats.push(seatId);
        } else {
          console.log(`Seat ${seatId} status: ${seatStatus}`);
        }
      });
      
      if (unavailableSeats.length > 0) {
        console.error('Some seats are unavailable:', unavailableSeats);
        alert(`Seats ${unavailableSeats.join(', ')} are no longer available. Please select different seats.`);
        // Refresh the seat layout without full page reload
        window.location.reload();
        return;
      }
      
      // If all seats are available, proceed with locking
      const response = await showtimesAPI.lockSeats(showtimeId, selectedSeats);
      console.log('Lock seats response:', response);
      setLockedSeats(selectedSeats);
      
      // Store booking information in sessionStorage
      const bookingInfo = {
        showtimeId: showtimeId,
        seats: selectedSeats,
        lockedUntil: response.lockedUntil,
        movieTitle: showtime?.movieId.title,
        theaterName: showtime?.theaterId.name,
        date: showtime?.date,
        time: showtime?.time,
        screen: showtime?.screen,
        ticketPrice: showtime?.price,
        totalAmount: selectedSeats.length * (typeof showtime?.price === 'string' ? parseFloat(showtime.price) : (showtime?.price || 0))
      };
      
      console.log('Storing booking info:', bookingInfo);
      sessionStorage.setItem('bookingInfo', JSON.stringify(bookingInfo));
      
      // Navigate to checkout
      navigate(`/movies/${showtime?.movieId._id}/checkout`);
    } catch (error: any) {
      console.error('Error locking seats:', error);
      
      // Provide more specific error messages based on the error
      if (error.response) {
        console.error('Error response:', error.response.data);
        if (error.response.status === 404) {
          alert('Showtime not found. Please try selecting a different showtime.');
        } else if (error.response.status === 400) {
          // Check if we have information about which seats are unavailable
          if (error.response.data && error.response.data.unavailableSeats) {
            const unavailableSeats = error.response.data.unavailableSeats;
            alert(`Seats ${unavailableSeats.join(', ')} are no longer available. Please select different seats.`);
          } else {
            alert('Some seats are no longer available. Please select different seats.');
          }
        } else {
          alert(`Error: ${error.response.data.message || 'Failed to lock seats. Please try again.'}`);
        }
      } else if (error.request) {
        // The request was made but no response was received
        alert('Network error. Please check your internet connection and try again.');
      } else {
        // Something happened in setting up the request
        alert('An unexpected error occurred. Please try again.');
      }
      
      // Refresh the seat layout
      window.location.reload();
    }
  };
  
  const handleSeatSelect = (seats: string[]) => {
    setSelectedSeats(seats);
  };
  
  // Use the showtime price if available, otherwise default to 299 (standard Indian Rupee price)
  const ticketPrice = typeof showtime?.price === 'string' ? parseFloat(showtime?.price) : (showtime?.price || 299.00);
  const totalAmount = selectedSeats.length * ticketPrice;
  
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 className="h-12 w-12 animate-spin text-filmflex-primary mb-4" />
        <p className="text-gray-400">Loading showtime details...</p>
      </div>
    );
  }

  if (error || !showtime) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <p className="text-red-500 mb-4">{error || 'Showtime not found'}</p>
        <Button 
          onClick={() => navigate(-1)}
          className="bg-filmflex-primary hover:bg-filmflex-primary/90"
        >
          Go Back
        </Button>
      </div>
    );
  }
  
  return (
    <div className="space-y-8">
      {/* Movie Info Bar */}
      <section className="p-4 border border-white/10 rounded-lg bg-filmflex-dark flex flex-col md:flex-row items-center gap-6">
        <div className="w-24 h-36 rounded overflow-hidden shrink-0">
          <img 
            src={showtime.movieId.posterUrl} 
            alt={showtime.movieId.title} 
            className="w-full h-full object-cover"
          />
        </div>
        
        <div className="flex-1">
          <h1 className="text-xl font-bold text-white mb-2">{showtime.movieId.title}</h1>
          <p className="text-gray-400 mb-4">{showtime.theaterId.name} · Screen {showtime.screen}</p>
          
          <div className="flex flex-wrap gap-4 text-sm">
            <div className="flex items-center">
              <Calendar className="h-4 w-4 mr-2 text-filmflex-primary" />
              <span>{new Date(showtime.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
            <div className="flex items-center">
              <Clock className="h-4 w-4 mr-2 text-filmflex-primary" />
              <span>{showtime.time}</span>
            </div>
            <div className="flex items-center">
              <Users className="h-4 w-4 mr-2 text-filmflex-primary" />
              <span>{selectedSeats.length} Tickets</span>
            </div>
          </div>
        </div>
      </section>
      
      {/* Seat Selection */}
      <section className="p-6 border border-white/10 rounded-lg bg-filmflex-dark">
        <h2 className="text-xl font-bold text-white mb-6 text-center">Select Your Seats</h2>
        
        <SeatGrid showtimeId={showtimeId || ''} onSeatSelect={handleSeatSelect} />
      </section>
      
      {/* Summary */}
      <section className="p-6 border border-white/10 rounded-lg bg-filmflex-dark">
        <h2 className="text-xl font-bold text-white mb-4">Booking Summary</h2>
        
        {selectedSeats.length > 0 ? (
          <div>
            <div className="space-y-4 mb-6">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-gray-300">Standard Tickets × {selectedSeats.length}</p>
                  <p className="text-xs text-gray-500">
                    Seats: {selectedSeats.join(", ")}
                  </p>
                </div>
                <p className="text-white flex items-center">
                  <IndianRupee className="h-4 w-4 mr-1" />
                  {(selectedSeats.length * ticketPrice).toFixed(2)}
                </p>
              </div>
              
              <div className="border-t border-white/10 pt-4">
                <div className="flex justify-between items-center">
                  <p className="font-semibold text-white">Total Amount</p>
                  <p className="font-semibold text-white flex items-center">
                    <IndianRupee className="h-4 w-4 mr-1" />
                    {totalAmount.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>
            
            <Button 
              className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90"
              disabled={selectedSeats.length === 0}
              onClick={lockSelectedSeats}
            >
              Continue to Payment
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-gray-400">
              Please select at least one seat to continue
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

export default SeatSelection;
