import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import MovieCard from "@/components/movies/MovieCard";
import { Search, IndianRupee, Loader2 } from "lucide-react";
import { useHome } from "@/hooks/queries";

// Import MovieCardProps type from the MovieCard component
interface MovieCardProps {
  id: string;
  title: string;
  posterUrl: string;
  releaseDate: string;
  duration: string;
  genre: string;
  price?: string;
}

interface Movie {
  _id: string;
  id?: string; // For compatibility with existing code
  title: string;
  posterUrl: string;
  releaseDate: string | Date;
  duration: string;
  genre: string[] | string;
  price: string;
  status?: string;
  isFeatured?: boolean;
}

interface Promo {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  code: string;
  discount: number;
}

interface HomeData {
  featuredMovies: Movie[];
  nowPlayingMovies: Movie[];
  genres: string[];
  promos: Promo[];
}

const toCard = (movie: Movie, firstGenreOnly: boolean): Movie => ({
  id: movie._id, // Ensure id is available for the key prop
  _id: movie._id,
  title: movie.title,
  posterUrl: movie.posterUrl,
  releaseDate: movie.releaseDate,
  duration: movie.duration,
  // MovieCard expects one genre; the now-playing filter needs all of them
  genre: firstGenreOnly && Array.isArray(movie.genre) ? movie.genre[0] : movie.genre,
  price: movie.price,
});

const Index: React.FC = () => {
  const [activeGenre, setActiveGenre] = useState("All");
  // Live updates (new movies, promos, shows) refresh this query in place; see LiveQuerySync.
  const { data, isPending: loading, isError } = useHome<HomeData>();
  const error = isError ? 'Failed to load home page data. Please try again later.' : null;

  const featuredMovies = useMemo(() => (data?.featuredMovies ?? []).map((m) => toCard(m, true)), [data]);
  const nowPlayingMovies = useMemo(() => (data?.nowPlayingMovies ?? []).map((m) => toCard(m, false)), [data]);
  const genres = data?.genres ?? ["All"];
  const promos = data?.promos ?? [];
  const filteredMovies = useMemo(
    () =>
      activeGenre === "All"
        ? nowPlayingMovies
        : nowPlayingMovies.filter((movie) => (Array.isArray(movie.genre) ? movie.genre.includes(activeGenre) : movie.genre === activeGenre)),
    [activeGenre, nowPlayingMovies],
  );

  // Show loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center space-y-4">
          <Loader2 className="h-12 w-12 animate-spin text-filmflex-primary-text" />
          <p className="text-gray-400">Loading amazing movies for you...</p>
        </div>
      </div>
    );
  }
  
  // Show error state
  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-4">
          <p className="text-red-500">{error}</p>
          <Button onClick={() => window.location.reload()} className="bg-filmflex-primary hover:bg-filmflex-primary/90">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="relative rounded-2xl overflow-hidden h-[500px] flex items-end">
        <div className="absolute inset-0">
          <img 
            src="https://m.media-amazon.com/images/M/MV5BY2NkZjEzMDgtN2RjYy00YzM1LWI4ZmQtMjIwYjFjNmI3ZGEwXkEyXkFqcGdeQXVyNzkwMjQ5NzM@._V1_.jpg"
            alt="Hero Banner" 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
        </div>
        
        <div className="relative z-10 p-8 container mx-auto">
          <div className="max-w-2xl">
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">The Latest Blockbusters</h1>
            <p className="text-gray-300 mb-6 text-lg">
              Experience the magic of cinema with the latest releases, all in one place.
            </p>
            <div className="flex flex-wrap gap-4">
              <Button asChild size="lg" className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                <Link to="/movies">Browse Movies</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-white text-white hover:bg-white/10">
                <Link to="/showtimes">View Showtimes</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
      
      {/* Movie Search */}
      <section className="container mx-auto">
        <div className="relative">
          <input
            type="text"
            placeholder="Search for movies, theaters, or showtimes..."
            className="w-full h-14 pl-5 pr-12 rounded-full bg-filmflex-dark border border-white/20 text-white focus:outline-none focus:border-filmflex-primary"
          />
          <Search className="absolute right-5 top-4 h-6 w-6 text-gray-400" />
        </div>
      </section>
      
      {/* Featured Movies */}
      <section className="container mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-white">Featured Movies</h2>
          <Button asChild variant="ghost">
            <Link to="/movies" className="text-filmflex-primary-text">View All</Link>
          </Button>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {featuredMovies.length > 0 ? (
            featuredMovies.map((movie) => (
              <MovieCard 
                key={movie.id} 
                id={movie.id}
                title={movie.title}
                posterUrl={movie.posterUrl}
                releaseDate={typeof movie.releaseDate === 'string' ? movie.releaseDate : new Date(movie.releaseDate).getFullYear().toString()}
                duration={movie.duration}
                genre={typeof movie.genre === 'string' ? movie.genre : movie.genre[0]}
                price={movie.price}
              />
            ))
          ) : (
            <div className="col-span-4 text-center py-8">
              <p className="text-gray-400">No featured movies available at the moment.</p>
            </div>
          )}
        </div>
      </section>
      
      {/* Genre Filter */}
      <section className="container mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-white">Now Showing</h2>
          <div className="hidden md:block">
            <div className="flex items-center space-x-2">
              {genres.map((genre) => (
                <Button 
                  key={genre}
                  variant={activeGenre === genre ? "default" : "outline"} 
                  size="sm"
                  className={
                    activeGenre === genre 
                      ? "bg-filmflex-primary hover:bg-filmflex-primary/90" 
                      : ""
                  }
                  onClick={() => setActiveGenre(genre)}
                >
                  {genre}
                </Button>
              ))}
            </div>
          </div>
        </div>
        
        <div className="md:hidden overflow-x-auto pb-4 mb-4">
          <div className="flex space-x-2">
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
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {filteredMovies.length > 0 ? (
            filteredMovies.map((movie) => (
              <MovieCard 
                key={movie.id} 
                id={movie.id}
                title={movie.title}
                posterUrl={movie.posterUrl}
                releaseDate={typeof movie.releaseDate === 'string' ? movie.releaseDate : new Date(movie.releaseDate).getFullYear().toString()}
                duration={movie.duration}
                genre={typeof movie.genre === 'string' ? movie.genre : movie.genre[0]}
                price={movie.price}
              />
            ))
          ) : (
            <div className="col-span-4 text-center py-8">
              <p className="text-gray-400">No movies available for this genre.</p>
              <Button 
                onClick={() => setActiveGenre("All")} 
                className="mt-4 bg-filmflex-primary hover:bg-filmflex-primary/90"
              >
                View All Movies
              </Button>
            </div>
          )}
        </div>
      </section>
      
      {/* Promo Banner */}
      {promos.length > 0 && (
        <section className="container mx-auto">
          <div className="relative rounded-xl overflow-hidden h-64">
            <div className="absolute inset-0">
              <img 
                src={promos[0].imageUrl}
                alt={promos[0].title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 to-transparent"></div>
            </div>
            
            <div className="relative z-10 p-8 flex flex-col justify-center h-full">
              <div className="max-w-lg">
                <h2 className="text-3xl font-bold text-white mb-2">{promos[0].title}</h2>
                <p className="text-gray-300 mb-4">
                  {promos[0].description}
                </p>
                <Button className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                  <span className="flex items-center">
                    <span className="mr-1">Book Now</span>
                    <IndianRupee className="h-4 w-4" />
                  </span>
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export default Index;
