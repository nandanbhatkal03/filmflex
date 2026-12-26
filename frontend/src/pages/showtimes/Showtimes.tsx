import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { 
  Popover,
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { addDays, format, isSameDay, parseISO } from "date-fns";
import { CalendarIcon, Loader2, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { theatersAPI, showtimesAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";

// Define interfaces for the data types
interface Theater {
  _id: string;
  name: string;
  location: string;
}

interface Movie {
  _id: string;
  title: string;
  posterUrl: string;
  duration: string;
  genre: string[];
  rating: number;
}

interface ShowtimeTime {
  id: string;
  time: string;
  screen: string;
  price: string;
  availableSeats: number;
  date: string;
}

interface MovieShowtime {
  movie: Movie;
  times: ShowtimeTime[];
}

interface TheaterShowtimes {
  theater: Theater;
  movies: MovieShowtime[];
}

const Showtimes: React.FC = () => {
  const { tick, isLiveUpdate } = useLiveRefresh(["showtime", "theater", "movie", "availability"]);
  const [theaters, setTheaters] = useState<Theater[]>([]);
  const [searchParams] = useSearchParams();
  const [selectedTheater, setSelectedTheater] = useState<string | null>(searchParams.get("theater"));
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [searchQuery, setSearchQuery] = useState("");
  const [showtimesByTheater, setShowtimesByTheater] = useState<Record<string, { theater: Theater; movies: MovieShowtime[] }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [availableDates, setAvailableDates] = useState<string[]>([]);

  // Fetch theaters
  useEffect(() => {
    const fetchTheaters = async () => {
      try {
        const data = await theatersAPI.getAll({ status: 'active' });
        setTheaters(data);
      } catch (err) {
        console.error("Error fetching theaters:", err);
        setError("Failed to load theaters. Please try again later.");
      }
    };
    
    fetchTheaters();
  }, [tick]);

  // Fetch available dates
  useEffect(() => {
    const fetchAvailableDates = async () => {
      try {
        const dates = await showtimesAPI.getAvailableDates();
        setAvailableDates(dates);
      } catch (err) {
        console.error("Error fetching available dates:", err);
      }
    };
    
    fetchAvailableDates();
  }, [tick]);

  // Fetch showtimes when date or selected theater changes
  useEffect(() => {
    const quiet = isLiveUpdate();
    const fetchShowtimes = async () => {
      try {
        if (!quiet) setLoading(true);
        const formattedDate = format(selectedDate, 'yyyy-MM-dd');
        
        // Prepare params for the API call
        const params: Record<string, any> = { date: formattedDate };
        if (selectedTheater) {
          params.theaterId = selectedTheater;
        }
        
        const data = await showtimesAPI.getGrouped(params);
        
        // Transform the data to match our component's expected format
        const showtimesByTheaterMap: Record<string, { theater: Theater; movies: MovieShowtime[] }> = {};
        
        data.forEach((item: { theater: Theater; movies: MovieShowtime[] }) => {
          // Skip items with missing theater data
          if (!item.theater || !item.theater._id) {
            console.warn('Skipping showtime item with missing theater data');
            return;
          }
          
          // Filter movies with proper null checks
          const filteredMovies = (item.movies || []).filter(movieShowtime => {
            // Skip items with missing movie data
            if (!movieShowtime || !movieShowtime.movie || !movieShowtime.movie.title) {
              return false;
            }
            return !searchQuery || movieShowtime.movie.title.toLowerCase().includes(searchQuery.toLowerCase());
          });
          
          showtimesByTheaterMap[item.theater._id] = {
            theater: item.theater,
            movies: filteredMovies
          };
        });
        
        setShowtimesByTheater(showtimesByTheaterMap);
        setError("");
      } catch (err) {
        console.error("Error fetching showtimes:", err);
        if (!quiet) setError("Failed to load showtimes. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchShowtimes();
  }, [selectedDate, selectedTheater, searchQuery, tick]);

  return (
    <div className="container mx-auto py-6 px-4">
      <h1 className="text-3xl font-bold text-white mb-6">Movie Showtimes</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="space-y-2">
          <label htmlFor="theater" className="text-sm font-medium text-gray-300">Select Theater</label>
          <Select
            value={selectedTheater || "all"}
            onValueChange={(value) => setSelectedTheater(value === "all" ? null : value)}
          >
            <SelectTrigger id="theater" className="w-full">
              <SelectValue placeholder="All Theaters" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Theaters</SelectItem>
              {theaters.map((theater) => (
                <SelectItem key={theater._id} value={theater._id}>
                  {theater.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Select Date</label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="w-full justify-start text-left font-normal"
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {format(selectedDate, "PPP")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => date && setSelectedDate(date)}
                initialFocus
                disabled={(date) => {
                  // Only allow dates that have showtimes
                  if (date < new Date(new Date().setHours(0, 0, 0, 0))) {
                    return true;
                  }
                  
                  // Check if date is in available dates
                  const formattedDate = format(date, 'yyyy-MM-dd');
                  return !availableDates.includes(formattedDate);
                }}
              />
            </PopoverContent>
          </Popover>
        </div>
        
        <div className="space-y-2">
          <label htmlFor="search" className="text-sm font-medium text-gray-300">Search Movie</label>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-500" />
            <Input 
              id="search"
              placeholder="Search by movie title" 
              className="pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>
      
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-filmflex-primary" />
          <span className="ml-2 text-white">Loading showtimes...</span>
        </div>
      ) : error ? (
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">Error</h3>
          <p className="text-gray-400">{error}</p>
        </div>
      ) : Object.values(showtimesByTheater).filter(item => item.movies.length > 0).length > 0 ? (
        Object.values(showtimesByTheater)
          .filter(item => item.movies.length > 0)
          .map(({ theater, movies }) => (
          <div key={theater._id} className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10 mb-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-xl font-semibold text-white">{theater.name}</h2>
                <p className="text-gray-400">{theater.location}</p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/theaters/${theater._id}`}>Theater Info</Link>
              </Button>
            </div>
            
            <div className="space-y-6">
              {movies.map(({ movie, times }) => (
                <div key={movie._id} className="border-t border-white/10 pt-4">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <Link to={`/movies/${movie._id}`} className="text-white hover:text-filmflex-primary font-medium">
                        {movie.title}
                      </Link>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs text-gray-400">{movie.duration}</span>
                        <Badge variant="outline" className="text-xs">
                          {Number(movie.rating || 0).toFixed(1)}/10
                        </Badge>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="text-filmflex-primary" asChild>
                      <Link to={`/movies/${movie._id}`}>Details</Link>
                    </Button>
                  </div>
                  
                  <div className="flex flex-wrap gap-2 mt-3">
                    {times.map((timeObj) => (
                      <Button 
                        key={timeObj.id} 
                        variant="outline" 
                        size="sm"
                        className="hover:bg-filmflex-primary hover:text-white transition-colors"
                        asChild
                      >
                        <Link to={`/movies/${movie._id}/booking?showtimeId=${timeObj.id}`}>
                          {timeObj.time}
                        </Link>
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">No showtimes found</h3>
          <p className="text-gray-400">Try selecting a different date, theater, or search query.</p>
        </div>
      )}
    </div>
  );
};

export default Showtimes;
