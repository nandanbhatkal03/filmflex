import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import MovieCard from "@/components/movies/MovieCard";
import { moviesAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";
import { usePagedList } from "@/hooks/use-paged-list";
import { Loader2 } from "lucide-react";
// Available filters
const filters = [
  { name: "Now Showing", value: "active" },
  { name: "Coming Soon", value: "upcoming" },
  { name: "Top Rated", value: "top_rated" }
];

// Interface for Movie type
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

const Movies: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeGenre, setActiveGenre] = useState("All");
  const [activeFilter, setActiveFilter] = useState("active");
  const [genres, setGenres] = useState<string[]>(["All"]);
  const { tick, isLiveUpdate } = useLiveRefresh(["movie"]);

  // Search runs on the server (so it covers every page), 300 ms after typing stops.
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const params: Record<string, string> = {};
  if (activeFilter === "top_rated") params.sort = "rating";
  else if (activeFilter) params.status = activeFilter;
  if (activeGenre !== "All") params.genre = activeGenre;
  if (debouncedSearch) params.search = debouncedSearch;

  const { items: movies, total, hasMore, loading, loadingMore, error: loadError, loadMore } = usePagedList<Movie>(
    (page) => moviesAPI.getPage<Movie>(page, params),
    JSON.stringify(params),
    { tick, isLiveUpdate },
  );
  const error = loadError ? "Failed to load movies. Please try again later." : "";
  
  // Fetch genres
  useEffect(() => {
    const fetchGenres = async () => {
      try {
        const genresData = await moviesAPI.getGenres();
        setGenres(genresData);
      } catch (err) {
        console.error("Error fetching genres:", err);
      }
    };
    
    fetchGenres();
  }, [tick]);
  
  const filteredMovies = movies;

  return (
    <div className="max-w-6xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-2">Movies</h1>
      <p className="text-gray-400 mb-6">Browse our collection of movies and find your next favorite.</p>
      
      <div className="flex flex-col md:flex-row justify-between gap-4 mb-8">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-2.5 h-5 w-5 text-gray-500" />
          <Input 
            placeholder="Search movies..."
            className="pl-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <div className="flex flex-wrap gap-2">
          {filters.map((filter) => (
            <Button 
              key={filter.value}
              variant={activeFilter === filter.value ? "default" : "outline"}
              className={activeFilter === filter.value ? "bg-filmflex-primary hover:bg-filmflex-primary/90" : ""}
              onClick={() => setActiveFilter(filter.value)}
            >
              {filter.name}
            </Button>
          ))}
        </div>
      </div>
      
      <div className="overflow-x-auto pb-4 mb-6">
        <div className="flex space-x-2 min-w-max">
          {genres.map((genre) => (
            <Button 
              key={genre}
              variant={activeGenre === genre ? "default" : "outline"}
              size="sm"
              className={`whitespace-nowrap ${
                activeGenre === genre
                  ? "bg-filmflex-primary hover:bg-filmflex-primary/90" 
                  : ""
              }`}
              onClick={() => setActiveGenre(genre)}
            >
              {genre}
            </Button>
          ))}
        </div>
      </div>
      
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-filmflex-primary" />
          <span className="ml-2 text-white">Loading movies...</span>
        </div>
      ) : error ? (
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">Error</h3>
          <p className="text-gray-400">{error}</p>
        </div>
      ) : filteredMovies.length > 0 ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {filteredMovies.map((movie) => (
            <Link key={movie._id} to={`/movies/${movie._id}`} className="block">
              <MovieCard 
                id={movie._id}
                title={movie.title}
                posterUrl={movie.posterUrl}
                releaseDate={movie.releaseDate}
                duration={movie.duration}
                genre={Array.isArray(movie.genre) ? movie.genre[0] : movie.genre}
                price={movie.price}
              />
            </Link>
          ))}
          </div>
          {hasMore && (
            <div className="mt-8 flex flex-col items-center gap-2">
              <p className="text-sm text-gray-400">Showing {movies.length} of {total} movies</p>
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...</> : "Load more"}
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">No movies found</h3>
          <p className="text-gray-400">Try adjusting your search or filter criteria.</p>
        </div>
      )}
      
      <div className="mt-12 bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10">
        <div className="relative h-64">
          <img 
            src="https://images.unsplash.com/photo-1489599849927-2ee91cede3ba" 
            alt="Upcoming Movies" 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 to-transparent"></div>
          <div className="absolute inset-0 flex flex-col justify-center p-8 md:max-w-xl">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">Stay Updated</h2>
            <p className="text-gray-300 mb-6">
              Subscribe to our newsletter to receive updates about upcoming movies, exclusive premieres, and special offers.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input placeholder="Your email address" className="flex-grow" />
              <Button className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                Subscribe
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Movies;
