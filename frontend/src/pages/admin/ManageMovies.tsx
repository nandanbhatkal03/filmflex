
import React, { useEffect, useState } from "react";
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
  Edit,
  Trash,
  Plus,
  Calendar,
  Clock,
  IndianRupee,
  Loader2
} from "lucide-react";
import { adminMoviesAPI, apiErrorMessage } from "@/utils/api";
import { flattenPages, useAdminMoviePages, useInvalidatingMutation } from "@/hooks/queries";
import { qk } from "@/hooks/query-keys";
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
import type { Movie, MovieBody, MovieUpdateBody } from "@/types/api.generated";

const ManageMovies: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);

  // Search runs on the API (title or genre), so it covers movies not loaded yet.
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Live: movie changes invalidate this query (LiveQuerySync).
  const moviesQuery = useAdminMoviePages(search);
  const { items: movies, total } = flattenPages(moviesQuery.data);
  const hasMore = Boolean(moviesQuery.hasNextPage);
  const isLoading = moviesQuery.isPending;
  const loadingMore = moviesQuery.isFetchingNextPage;
  const loadMore = () => moviesQuery.fetchNextPage();
  const error = moviesQuery.isError ? 'Failed to load movies. Please try again.' : null;

  // A movie change shows up in every list, the home page and showtime listings.
  const changed = [qk.movies.all, qk.home, qk.showtimes.all, qk.admin.all];
  const createMovie = useInvalidatingMutation((movie: MovieBody) => adminMoviesAPI.create(movie), changed);
  const updateMovie = useInvalidatingMutation(({ id, movie }: { id: string; movie: MovieUpdateBody }) => adminMoviesAPI.update(id, movie), changed);
  const deleteMovie = useInvalidatingMutation((id: string) => adminMoviesAPI.delete(id), changed);
  const isSubmitting = createMovie.isPending || updateMovie.isPending || deleteMovie.isPending;
  
  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-500/20 text-green-400';
      case 'upcoming':
        return 'bg-blue-500/20 text-blue-300';
      case 'archived':
        return 'bg-gray-500/20 text-gray-400';
      default:
        return 'bg-gray-500/20 text-gray-400';
    }
  };
  
  const filteredMovies = movies; // filtered by the API

  const handleAddMovie = async (data: MovieFormData) => {
    try {
      
      // Prepare movie data for API
      const movieData: MovieBody = {
        title: data.title,
        posterUrl: data.posterUrl,
        backdropUrl: data.posterUrl, // Using posterUrl as backdropUrl for simplicity
        duration: data.duration,
        genre: data.genre, // "Drama, Action": the API splits it
        releaseDate: data.releaseDate.toISOString(),
        status: data.status,
        description: data.description,
        price: data.price,
        director: 'Unknown', // Default value
        cast: ['Unknown'], // Default value
        rating: 0 // Default value
      };
      
      await createMovie.mutateAsync(movieData);
      setIsAddDialogOpen(false);
      toast.success(`${data.title} has been added successfully!`);
    } catch (error) {
      console.error('Error adding movie:', error);
      toast.error(apiErrorMessage(error, 'Failed to add movie. Please try again.'));
    }
  };
  
  const handleEditMovie = async (data: MovieFormData) => {
    try {
      if (!selectedMovie) return;
      
      
      // Only the fields the form edits; the rest of the movie stays as it is.
      const movieData: MovieUpdateBody = {
        title: data.title,
        posterUrl: data.posterUrl,
        duration: data.duration,
        genre: data.genre, // every genre, comma-separated
        releaseDate: data.releaseDate.toISOString(),
        status: data.status,
        description: data.description,
        price: data.price,
      };
      
      await updateMovie.mutateAsync({ id: selectedMovie._id, movie: movieData });
      setIsEditDialogOpen(false);
      setSelectedMovie(null);
      toast.success(`${data.title} has been updated successfully!`);
    } catch (error) {
      console.error('Error updating movie:', error);
      toast.error(apiErrorMessage(error, 'Failed to update movie. Please try again.'));
    }
  };
  
  const handleDeleteMovie = async () => {
    try {
      if (!selectedMovie) return;
      
      
      await deleteMovie.mutateAsync(selectedMovie._id);
      setIsDeleteDialogOpen(false);
      setSelectedMovie(null);
      toast.success(`${selectedMovie.title} has been deleted successfully!`);
    } catch (error) {
      console.error('Error deleting movie:', error);
      toast.error(apiErrorMessage(error, 'Failed to delete movie. Please try again.'));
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
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search movies..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-filmflex-secondary/50"
              />
            </div>
            
          </div>
          
          {isLoading ? (
            <div className="flex justify-center items-center py-12" role="status">
              <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary-text" aria-hidden="true" />
              <span className="ml-3 text-lg">Loading movies...</span>
            </div>
          ) : error ? (
            <div className="py-12 text-center">
              <p className="text-red-400">{error}</p>
              <Button variant="outline" className="mt-4" onClick={() => moviesQuery.refetch()}>
                Try again
              </Button>
            </div>
          ) : filteredMovies.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <p className="text-lg">No movies found</p>
              <p className="text-sm">{search ? "Try a different search term" : "Add a movie or import from TMDB to get started"}</p>
            </div>
          ) : (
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
                            <span key={index} className="px-2 py-1 rounded-full bg-filmflex-primary/10 text-filmflex-primary-text text-xs">
                              {g}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="px-2 py-1 rounded-full bg-filmflex-primary/10 text-filmflex-primary-text text-xs">
                          {movie.genre}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center">
                        <Calendar className="h-3 w-3 mr-2 text-gray-400" />
                        {new Date(movie.releaseDate).toLocaleDateString()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center">
                        <IndianRupee className="h-3 w-3 mr-1 text-green-400" />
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
                        aria-label={`Edit ${movie.title}`}
                        onClick={() => {
                          // Format movie object for the dialog
                          setSelectedMovie(movie);
                          setIsEditDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-red-500"
                        aria-label={`Delete ${movie.title}`}
                        onClick={() => {
                          setSelectedMovie(movie);
                          setIsDeleteDialogOpen(true);
                        }}
                      >
                        <Trash className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          )}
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
          movie={selectedMovie}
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
