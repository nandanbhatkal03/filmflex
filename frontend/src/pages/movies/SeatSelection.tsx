import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import SeatGrid from "@/components/booking/SeatGrid";
import { showtimesAPI, apiErrorMessage } from "@/utils/api";
import { calculateFees, CONVENIENCE_FEE_PERCENT } from "@/utils/pricing";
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
  };
  theaterId: {
    _id: string;
    name: string;
    location: string;
  };
  date: string;
  time: string;
  screen: string;
  price: number;
  totalSeats: number;
  availableSeats: number;
}

const SeatSelection: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [showtime, setShowtime] = useState<ShowtimeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [unavailableSeats, setUnavailableSeats] = useState<string[]>([]);

  const showtimeId = new URLSearchParams(location.search).get('showtimeId');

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
        setShowtime(await showtimesAPI.getById(showtimeId));
      } catch (err: any) {
        setError(err?.response?.status === 404 ? 'This showtime no longer exists.' : 'Failed to load showtime details. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchShowtime();
  }, [showtimeId]);

  const lockSelectedSeats = async () => {
    if (!showtimeId || !showtime || selectedSeats.length === 0) return;
    try {
      setLocking(true);
      const response = await showtimesAPI.lockSeats(showtimeId, selectedSeats);
      sessionStorage.setItem('bookingInfo', JSON.stringify({
        showtimeId,
        seats: response.seats,
        lockedUntil: response.lockedUntil,
        movieTitle: showtime.movieId.title,
        theaterName: showtime.theaterId.name,
        date: showtime.date,
        time: showtime.time,
        screen: showtime.screen,
      }));
      navigate(`/movies/${showtime.movieId._id}/checkout`);
    } catch (err: any) {
      const status = err?.response?.status;
      const taken: string[] = err?.response?.data?.unavailableSeats || [];
      if (status === 409 && taken.length) {
        toast.error(`Seat${taken.length > 1 ? 's' : ''} ${taken.join(', ')} ${taken.length > 1 ? 'were' : 'was'} just taken. Please choose different seats.`);
        setUnavailableSeats(taken);
      } else if (!err?.response) {
        toast.error('Network error. Please check your connection and try again.');
      } else {
        toast.error(apiErrorMessage(err, 'Failed to hold your seats. Please try again.'));
      }
      setRefreshKey((k) => k + 1);
    } finally {
      setLocking(false);
    }
  };

  const ticketPrice = Number(showtime?.price) || 0;
  const { subtotal, convenienceFee, total } = calculateFees(selectedSeats.length, ticketPrice);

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
        <Button onClick={() => navigate(-1)} className="bg-filmflex-primary hover:bg-filmflex-primary/90">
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
          <img src={showtime.movieId.posterUrl} alt={showtime.movieId.title} className="w-full h-full object-cover" />
        </div>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-white mb-2">{showtime.movieId.title}</h1>
          <p className="text-gray-400 mb-4">{showtime.theaterId.name} · Screen {showtime.screen}</p>
          <div className="flex flex-wrap gap-4 text-sm">
            <div className="flex items-center">
              <Calendar className="h-4 w-4 mr-2 text-filmflex-primary" />
              <span>{new Date(`${showtime.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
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
        <SeatGrid
          showtimeId={showtimeId || ''}
          onSeatSelect={setSelectedSeats}
          refreshKey={refreshKey}
          unavailableSeats={unavailableSeats}
        />
      </section>

      {/* Summary */}
      <section className="p-6 border border-white/10 rounded-lg bg-filmflex-dark">
        <h2 className="text-xl font-bold text-white mb-4">Booking Summary</h2>
        {selectedSeats.length > 0 ? (
          <div>
            <div className="space-y-4 mb-6">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-gray-300">Tickets × {selectedSeats.length}</p>
                  <p className="text-xs text-gray-500">Seats: {selectedSeats.join(", ")}</p>
                </div>
                <p className="text-white flex items-center">
                  <IndianRupee className="h-4 w-4 mr-1" />
                  {subtotal.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex justify-between items-center">
                <p className="text-gray-300">Convenience fee ({CONVENIENCE_FEE_PERCENT}%)</p>
                <p className="text-white flex items-center">
                  <IndianRupee className="h-4 w-4 mr-1" />
                  {convenienceFee.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="border-t border-white/10 pt-4">
                <div className="flex justify-between items-center">
                  <p className="font-semibold text-white">Total Amount</p>
                  <p className="font-semibold text-white flex items-center">
                    <IndianRupee className="h-4 w-4 mr-1" />
                    {total.toLocaleString('en-IN')}
                  </p>
                </div>
                <p className="text-xs text-gray-500 mt-1">Promo codes are applied at checkout. Seats are held for 5 minutes once you continue.</p>
              </div>
            </div>
            <Button
              className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90"
              disabled={selectedSeats.length === 0 || locking}
              onClick={lockSelectedSeats}
            >
              {locking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continue to Payment
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-gray-400">Please select at least one seat to continue</p>
          </div>
        )}
      </section>
    </div>
  );
};

export default SeatSelection;
