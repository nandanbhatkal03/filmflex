
import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Calendar, Clock, IndianRupee } from "lucide-react";

interface MovieCardProps {
  id: string;
  title: string;
  posterUrl: string;
  releaseDate: string;
  duration: string;
  genre: string;
  price?: string;
}

const MovieCard: React.FC<MovieCardProps> = ({
  id,
  title,
  posterUrl,
  releaseDate,
  duration,
  genre,
  price
}) => {
  return (
    <div className="movie-card group">
      <div className="aspect-[2/3] relative overflow-hidden rounded-lg">
        <img 
          src={posterUrl} 
          alt={title} 
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
        />
        <div className="movie-card-overlay">
          <div className="absolute inset-0 flex flex-col justify-end p-4">
            <h3 className="text-white font-bold">{title}</h3>
            <p className="text-gray-300 text-sm">{genre}</p>
            <div className="flex items-center mt-2 text-xs text-gray-300">
              <Calendar className="h-3 w-3 mr-1" />
              <span className="mr-3">{releaseDate}</span>
              <Clock className="h-3 w-3 mr-1" />
              <span>{duration}</span>
              {price && (
                <div className="ml-auto flex items-center">
                  <IndianRupee className="h-3 w-3 mr-1 text-filmflex-primary-text" />
                  <span className="text-filmflex-primary-text font-semibold">{price.replace('₹', '')}</span>
                </div>
              )}
            </div>
            <Button asChild className="mt-3 bg-filmflex-primary hover:bg-filmflex-primary/90 text-white w-full">
              <Link to={`/movies/${id}`}>Book Tickets</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MovieCard;
