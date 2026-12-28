import React, { useMemo, useState } from "react";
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
import { useAvailableDates, useGroupedShowtimes, useTheaters } from "@/hooks/queries";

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
  const [searchParams] = useSearchParams();
  const [selectedTheater, setSelectedTheater] = useState<string | null>(searchParams.get("theater"));
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [searchQuery, setSearchQuery] = useState("");

  // Show, theater and seat-count changes arrive live (LiveQuerySync invalidates these queries).
  const theaters = useTheaters<Theater>({ status: 'active' }).data ?? [];
  const availableDates = useAvailableDates().data ?? [];
  const groupedParams: Record<string, string> = { date: format(selectedDate, 'yyyy-MM-dd') };
  if (selectedTheater) groupedParams.theaterId = selectedTheater;
  const groupedQuery = useGroupedShowtimes<{ theater: Theater; movies: MovieShowtime[] }>(groupedParams);
  const loading = groupedQuery.isPending;
  const error = groupedQuery.isError ? "Failed to load showtimes. Please try again later." : "";

  // The title search filters what is loaded; it needs no request.
  const showtimesByTheater = useMemo(() => {
    const map: Record<string, { theater: Theater; movies: MovieShowtime[] }> = {};
    const needle = searchQuery.toLowerCase();
    for (const item of groupedQuery.data ?? []) {
      if (!item.theater || !item.theater._id) continue; // skip items with missing theater data
      const movies = (item.movies || []).filter(
        (ms) => ms?.movie?.title && (!needle || ms.movie.title.toLowerCase().includes(needle)),
      );
      map[item.theater._id] = { theater: item.theater, movies };
    }
    return map;
  }, [groupedQuery.data, searchQuery]);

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
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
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
          <Loader2 className="h-10 w-10 animate-spin text-filmflex-primary-text" />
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
                      <Link to={`/movies/${movie._id}`} className="text-white hover:text-filmflex-primary-text font-medium">
                        {movie.title}
                      </Link>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs text-gray-400">{movie.duration}</span>
                        <Badge variant="outline" className="text-xs">
                          {Number(movie.rating || 0).toFixed(1)}/10
                        </Badge>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="text-filmflex-primary-text" asChild>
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
