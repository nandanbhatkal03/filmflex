
import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import MovieForm, { MovieFormData } from "../forms/MovieForm";

interface MovieDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: MovieFormData) => void;
  isSubmitting?: boolean;
  movie?: {
    _id: string;
    title: string;
    posterUrl: string;
    duration: string;
    genre: string[] | string;
    releaseDate: Date;
    status: "active" | "upcoming" | "archived";
    description: string;
    price?: string;
    backdropUrl?: string;
    director?: string;
    cast?: string[];
    rating?: number;
  };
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
          defaultValues={movie}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
        />
      </DialogContent>
    </Dialog>
  );
};

export default MovieDialog;
