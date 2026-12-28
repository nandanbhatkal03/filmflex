
import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import MovieForm, { MovieFormData } from "../forms/MovieForm";
import type { Movie } from "@/types/api.generated";

interface MovieDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: MovieFormData) => void;
  isSubmitting?: boolean;
  movie?: Movie;
  mode: "add" | "edit";
}

const MovieDialog: React.FC<MovieDialogProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  movie,
  mode,
}) => {
  const handleSubmit = (data: MovieFormData) => {
    onSubmit(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            {mode === "add" ? "Add New Movie" : "Edit Movie"}
          </DialogTitle>
          <DialogDescription>
            {mode === "add"
              ? "Fill in the details below to add a new movie."
              : "Update the movie details below."}
          </DialogDescription>
        </DialogHeader>

        <MovieForm
          defaultValues={
            movie && {
              title: movie.title,
              genre: movie.genre.join(", "),
              duration: movie.duration,
              releaseDate: new Date(movie.releaseDate),
              posterUrl: movie.posterUrl,
              description: movie.description,
              status: movie.status,
              price: movie.price,
            }
          }
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
        />
      </DialogContent>
    </Dialog>
  );
};

export default MovieDialog;
