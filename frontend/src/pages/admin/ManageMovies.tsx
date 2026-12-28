
import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { 
  Search,
  Filter,
  Edit,
  Trash,
  Plus,
  Film,
  Calendar,
  Clock,
  IndianRupee,
  Play,
  Loader2
} from "lucide-react";
import { adminMoviesAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";
import { usePagedList } from "@/hooks/use-paged-list";
import CatalogSyncButton from "@/components/admin/CatalogSyncButton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import MovieDialog from "@/components/admin/dialogs/MovieDialog";
import DeleteConfirmationDialog from "@/components/admin/dialogs/DeleteConfirmationDialog";
import { MovieFormData } from "@/components/admin/forms/MovieForm";

interface Movie {
  _id: string;
  title: string;
  posterUrl: string;
  backdropUrl: string;
  duration: string;
  genre: string[];
  releaseDate: Date;
  status: "active" | "upcoming" | "archived";
  description: string;
  price: string;
  director: string;
  cast: string[];
  rating: number;
  trailer?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ManageMovies: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { tick, isLiveUpdate } = useLiveRefresh(["movie"]);

  // Search runs on the API (title or genre), so it covers movies not loaded yet.
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const {
    items: movies,
    setItems: setMovies,
    total,
    hasMore,
    loading: isLoading,
    loadingMore,
    error: loadError,
    loadMore,
  } = usePagedList<Movie>(
    async (page) => {
      const result = await adminMoviesAPI.getPage<Movie>(page, search ? { search } : {});
      // Convert string dates to Date objects
      return {
        ...result,
        items: result.items.map((movie) => ({
          ...movie,
          releaseDate: new Date(movie.releaseDate),
          createdAt: new Date(movie.createdAt),
          updatedAt: new Date(movie.updatedAt),
        })),
      };
    },
    search,
    { tick, isLiveUpdate },
  );
  const error = loadError ? 'Failed to load movies. Please try again.' : null;
  
  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-500/20 text-green-500';
      case 'upcoming':
        return 'bg-blue-500/20 text-blue-500';
      case 'archived':
        return 'bg-gray-500/20 text-gray-500';
      default:
        return 'bg-gray-500/20 text-gray-500';
    }
  };
  
  const filteredMovies = movies; // filtered by the API

  const handleAddMovie = async (data: MovieFormData) => {
    try {
      setIsSubmitting(true);
      
      // Prepare movie data for API
      const movieData = {
        title: data.title,
        posterUrl: data.posterUrl,
        backdropUrl: data.posterUrl, // Using posterUrl as backdropUrl for simplicity
        duration: data.duration,
        genre: [data.genre], // Convert string to array for backend
        releaseDate: data.releaseDate,
        status: data.status,
        description: data.description,
        price: data.price,
        director: 'Unknown', // Default value
        cast: ['Unknown'], // Default value
        rating: 0 // Default value
      };
      
      // Call API to create movie
      const newMovie = await adminMoviesAPI.create(movieData);
      
      // Format the response for state update
      const formattedMovie = {
        ...newMovie,
        releaseDate: new Date(newMovie.releaseDate),
        createdAt: new Date(newMovie.createdAt),
        updatedAt: new Date(newMovie.updatedAt)
      };
      
      // Update state with new movie
      setMovies([...movies, formattedMovie]);
      setIsAddDialogOpen(false);
      toast.success(`${data.title} has been added successfully!`);
    } catch (error) {
      console.error('Error adding movie:', error);
      toast.error('Failed to add movie. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const handleEditMovie = async (data: MovieFormData) => {
    try {
      if (!selectedMovie) return;
      
      setIsSubmitting(true);
      
      // Prepare movie data for API
      const movieData = {
        title: data.title,
        posterUrl: data.posterUrl,
        backdropUrl: selectedMovie.backdropUrl,
        duration: data.duration,
        genre: Array.isArray(data.genre) ? data.genre : [data.genre], // Ensure genre is an array
        releaseDate: data.releaseDate,
        status: data.status,
        description: data.description,
        price: data.price,
        director: selectedMovie.director,
        cast: selectedMovie.cast,
        rating: selectedMovie.rating
      };
      
      // Call API to update movie
      const updatedMovie = await adminMoviesAPI.update(selectedMovie._id, movieData);
      
      // Format the response for state update
      const formattedMovie = {
        ...updatedMovie,
        releaseDate: new Date(updatedMovie.releaseDate),
        createdAt: new Date(updatedMovie.createdAt),
        updatedAt: new Date(updatedMovie.updatedAt)
      };
      
      // Update state with updated movie
      const updatedMovies = movies.map(movie => 
        movie._id === selectedMovie._id ? formattedMovie : movie
      );
      
      setMovies(updatedMovies);
      setIsEditDialogOpen(false);
      setSelectedMovie(null);
      toast.success(`${data.title} has been updated successfully!`);
    } catch (error) {
      console.error('Error updating movie:', error);
      toast.error('Failed to update movie. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const handleDeleteMovie = async () => {
    try {
      if (!selectedMovie) return;
      
      setIsSubmitting(true);
      
      // Call API to delete movie
      await adminMoviesAPI.delete(selectedMovie._id);
      
      // Update state by removing deleted movie
      const filteredMovies = movies.filter(movie => movie._id !== selectedMovie._id);
      
      setMovies(filteredMovies);
      setIsDeleteDialogOpen(false);
      setSelectedMovie(null);
      toast.success(`${selectedMovie.title} has been deleted successfully!`);
    } catch (error) {
      console.error('Error deleting movie:', error);
      toast.error('Failed to delete movie. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">Manage Movies</h1>
        
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <CatalogSyncButton action="import-tmdb" />
          <Button 
            className="bg-filmflex-primary hover:bg-filmflex-primary/90 w-full sm:w-auto"
            onClick={() => setIsAddDialogOpen(true)}
          >
            <Plus className="mr-2 h-4 w-4" />
            Add New Movie
          </Button>
        </div>
      </div>
      
      <Card className="bg-filmflex-dark border-white/10">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-medium text-white">
            Movies
          </CardTitle>
          <CardDescription className="text-gray-400">
            Manage all your movie listings here
          </CardDescription>
        </CardHeader>
        
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input
                placeholder="Search movies..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-filmflex-secondary/50"
              />
            </div>
            
            <Button variant="outline" className="w-full sm:w-auto">
              <Filter className="mr-2 h-4 w-4" />
              Filter
            </Button>
          </div>
          
          <div className="rounded-lg border border-white/10 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-white/5">
                  <TableHead className="w-[60px]"></TableHead>
                  <TableHead>Movie</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Genre</TableHead>
                  <TableHead>Release Date</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMovies.map((movie) => (
                  <TableRow key={movie._id} className="hover:bg-white/5">
                    <TableCell>
                      <div className="w-10 h-14 rounded overflow-hidden">
                        <img 
                          src={movie.posterUrl} 
                          alt={movie.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{movie.title}</TableCell>
                    <TableCell className="flex items-center">
                      <Clock className="h-3 w-3 mr-2 text-gray-400" />
                      {movie.duration}
                    </TableCell>
                    <TableCell>
                      {Array.isArray(movie.genre) ? (
                        <div className="flex flex-wrap gap-1">
                          {movie.genre.map((g, index) => (
                            <span key={index} className="px-2 py-1 rounded-full bg-filmflex-primary/10 text-filmflex-primary text-xs">
                              {g}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="px-2 py-1 rounded-full bg-filmflex-primary/10 text-filmflex-primary text-xs">
                          {movie.genre}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center">
                        <Calendar className="h-3 w-3 mr-2 text-gray-400" />
                        {movie.releaseDate.toLocaleDateString()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center">
                        <IndianRupee className="h-3 w-3 mr-1 text-green-500" />
                        <span>
                          {movie.price ? 
                            (typeof movie.price === 'string' && movie.price.includes('₹') ? 
                              movie.price.replace('₹', '') : movie.price) 
                            : '350'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeClass(movie.status)}`}>
                        {movie.status.charAt(0).toUpperCase() + movie.status.slice(1)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8"
                        onClick={() => {
                          // Format movie object for the dialog
                          setSelectedMovie(movie);
                          setIsEditDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-red-500"
                        onClick={() => {
                          setSelectedMovie(movie);
                          setIsDeleteDialogOpen(true);
                        }}
                      >
                        <Trash className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {hasMore && (
            <div className="mt-4 flex items-center justify-between text-sm text-gray-400">
              <span>Showing {movies.length} of {total} movies</span>
              <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? "Loading..." : "Load more"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      
      {/* Add Movie Dialog */}
      <MovieDialog
        isOpen={isAddDialogOpen}
        onClose={() => setIsAddDialogOpen(false)}
        onSubmit={handleAddMovie}
        isSubmitting={isSubmitting}
        mode="add"
      />
      
      {/* Edit Movie Dialog */}
      {selectedMovie && (
        <MovieDialog
          isOpen={isEditDialogOpen}
          onClose={() => {
            setIsEditDialogOpen(false);
            setSelectedMovie(null);
          }}
          onSubmit={handleEditMovie}
          isSubmitting={isSubmitting}
          movie={{
            _id: selectedMovie._id,
            title: selectedMovie.title,
            posterUrl: selectedMovie.posterUrl,
            duration: selectedMovie.duration,
            genre: selectedMovie.genre,
            releaseDate: new Date(selectedMovie.releaseDate),
            status: selectedMovie.status,
            description: selectedMovie.description,
            price: selectedMovie.price,
          }}
          mode="edit"
        />
      )}
      
      {/* Delete Movie Confirmation */}
      <DeleteConfirmationDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => {
          setIsDeleteDialogOpen(false);
          setSelectedMovie(null);
        }}
        onConfirm={handleDeleteMovie}
        title="Delete Movie"
        description={`Are you sure you want to delete "${selectedMovie?.title}"? This action cannot be undone.`}
        isDeleting={isSubmitting}
      />
    </div>
  );
};

export default ManageMovies;
