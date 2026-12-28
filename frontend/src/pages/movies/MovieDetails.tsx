
import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Calendar, Clock, Film, Star, Ticket, IndianRupee, Loader2 } from "lucide-react";
import ShowtimeSelector, { SelectableShowtime } from "@/components/booking/ShowtimeSelector";
import { moviesAPI, showtimesAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";

// Define interfaces for our data types
interface Movie {
  _id: string;
  title: string;
  posterUrl: string;
  backdropUrl: string;
  duration: string;
  genre: string[];
  releaseDate: string;
  status: string;
  description: string;
  price: string;
  director: string;
  cast: string[];
  rating: number;
  trailer: string;
}


const MovieDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const [movie, setMovie] = useState<Movie | null>(null);
  const [showtimes, setShowtimes] = useState<SelectableShowtime[]>([]);
  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // New shows, seat counts and started shows (which drop off the list) update live.
  const { tick, isLiveUpdate } = useLiveRefresh(["movie", "showtime", "availability"]);
  
  // Fetch movie details
  useEffect(() => {
    const quiet = isLiveUpdate();
    const fetchMovieDetails = async () => {
      try {
        if (!quiet) setLoading(true);
        if (!id) return;
        
        const movieData = await moviesAPI.getById(id);
        setMovie(movieData);
        
        // Fetch showtimes for this movie
        const showtimesData = await showtimesAPI.getAll({ movieId: id });
        setShowtimes(showtimesData);
        // Drop the selection if that show is gone (started, cancelled or sold out).
        setSelectedShowtimeId((sel) =>
          sel && showtimesData.some((s: SelectableShowtime) => s._id === sel && s.availableSeats > 0) ? sel : null
        );
        
        setError("");
      } catch (err) {
        console.error("Error fetching movie details:", err);
        if (!quiet) setError("Failed to load movie details. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchMovieDetails();
  }, [id, tick]);
  
  if (loading) {
    return (
      <div className="flex justify-center items-center py-20">
        <Loader2 className="h-10 w-10 animate-spin text-filmflex-primary" />
        <span className="ml-2 text-white">Loading movie details...</span>
      </div>
    );
  }
  
  if (error || !movie) {
    return (
      <div className="text-center py-20">
        <h1 className="text-2xl font-bold text-white mb-4">{error || "Movie Not Found"}</h1>
        <Link to="/movies" className="text-filmflex-primary hover:underline">
          Back to Movies
        </Link>
      </div>
    );
  }
  
  const prices = showtimes.map((st) => Number(st.price)).filter((p) => !Number.isNaN(p));

  return (
    <div className="space-y-8">
      {/* Movie Hero */}
      <section className="relative h-[500px] rounded-xl overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={movie.backdropUrl}
            alt={movie.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-filmflex-secondary via-filmflex-secondary/80 to-transparent"></div>
        </div>
        
        <div className="absolute bottom-0 left-0 right-0 p-8">
          <div className="flex flex-col md:flex-row gap-8">
            <div className="w-full md:w-[200px] h-[300px] rounded-lg overflow-hidden shadow-lg">
              <img 
                src={movie.posterUrl} 
                alt={movie.title} 
                className="w-full h-full object-cover"
              />
            </div>
            
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">{movie.title}</h1>
                <div className="flex items-center bg-filmflex-primary/20 px-3 py-1 rounded-full">
                  <IndianRupee className="h-4 w-4 mr-1 text-filmflex-primary" />
                  <span className="text-filmflex-primary font-semibold">{movie.price.replace('₹', '')}</span>
                </div>
              </div>
              
              <div className="flex flex-wrap items-center gap-3 text-sm text-gray-300 mb-4">
                <span className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {(() => {
                    try {
                      if (typeof movie.releaseDate === 'string') {
                        return new Date(movie.releaseDate).getFullYear().toString();
                      } else if (movie.releaseDate) {
                        // Handle any other possible format
                        return String(movie.releaseDate).slice(0, 4);
                      }
                      return 'N/A';
                    } catch (error) {
                      console.error('Error formatting release date:', error);
                      return 'N/A';
                    }
                  })()}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {movie.duration}
                </span>
                <span className="flex items-center gap-1">
                  <Star className="h-4 w-4 text-yellow-500" />
                  {movie.rating}/10
                </span>
                {movie.genre && movie.genre.map((g, index) => (
                  <span key={index} className="px-2 py-0.5 bg-filmflex-dark rounded-full">
                    {g}
                  </span>
                ))}
              </div>
              
              <div className="hidden md:block">
                <p className="text-gray-300 mb-6 line-clamp-2">
                  {movie.description}
                </p>
                
                <div className="flex flex-wrap gap-3">
                  <Button className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                    <Ticket className="mr-2 h-4 w-4" />
                    Book Tickets
                  </Button>
                  <Button variant="outline">
                    <Film className="mr-2 h-4 w-4" />
                    Watch Trailer
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      
      {/* Mobile Actions */}
      <section className="md:hidden">
        <div className="flex gap-3">
          <Button className="flex-1 bg-filmflex-primary hover:bg-filmflex-primary/90">
            <Ticket className="mr-2 h-4 w-4" />
            Book Tickets
          </Button>
          <Button variant="outline" className="flex-1">
            <Film className="mr-2 h-4 w-4" />
            Watch Trailer
          </Button>
        </div>
      </section>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          {/* Synopsis */}
          <section className="mb-8">
            <h2 className="text-xl font-bold text-white mb-4">Synopsis</h2>
            <p className="text-gray-300">
              {movie.description}
            </p>
          </section>
          
          {/* Cast & Crew */}
          <section className="mb-8">
            <h2 className="text-xl font-bold text-white mb-4">Cast & Crew</h2>
            <div>
              <div className="mb-4">
                <h3 className="text-sm text-gray-400">Director</h3>
                <p className="text-white">{movie.director}</p>
              </div>
              
              <div>
                <h3 className="text-sm text-gray-400 mb-2">Cast</h3>
                <div className="flex flex-wrap gap-2">
                  {movie.cast.map(person => (
                    <span 
                      key={person}
                      className="px-3 py-1 rounded-lg bg-filmflex-dark border border-gray-700 text-white text-sm"
                    >
                      {person}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
          
          {/* Trailer (an empty src would load this page inside the iframe) */}
          {movie.trailer && (
            <section>
              <h2 className="text-xl font-bold text-white mb-4">Trailer</h2>
              <div className="aspect-video rounded-lg overflow-hidden">
                <iframe
                  src={movie.trailer}
                  title={`${movie.title} Trailer`}
                  allowFullScreen
                  className="w-full h-full"
                ></iframe>
              </div>
            </section>
          )}
        </div>
        
        {/* Showtimes */}
        <section className="p-6 bg-filmflex-dark rounded-xl border border-white/10">
          <h2 className="text-xl font-bold text-white mb-6">Book Tickets</h2>
          
          {showtimes.length > 0 ? (
            <>
              <ShowtimeSelector showtimes={showtimes} onSelect={setSelectedShowtimeId} />

              <div className="mt-4 p-3 bg-filmflex-secondary/20 rounded-lg">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-300">Price Range:</span>
                  <span className="flex items-center text-white">
                    <IndianRupee className="h-3 w-3 mr-1" />
                    <span>
                      {Math.min(...prices) === Math.max(...prices)
                        ? Math.min(...prices)
                        : `${Math.min(...prices)} - ${Math.max(...prices)}`}
                    </span>
                  </span>
                </div>
              </div>

              <Button
                className="w-full mt-8 bg-filmflex-primary hover:bg-filmflex-primary/90"
                disabled={!selectedShowtimeId}
                onClick={() => navigate(`/movies/${id}/booking?showtimeId=${selectedShowtimeId}`)}
              >
                {selectedShowtimeId ? 'Continue to Seat Selection' : 'Pick a showtime to continue'}
              </Button>
            </>
          ) : (
            <div className="text-center py-6">
              <p className="text-gray-400">No showtimes available for this movie.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default MovieDetails;
