
import React, { useState, useEffect } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Calendar, Clock } from "lucide-react";
import { format } from "date-fns";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { 
  Popover,
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { adminShowtimesAPI } from "@/utils/api";

// Types for movies and theaters
interface Movie {
  _id: string;
  title: string;
}

interface Theater {
  _id: string;
  name: string;
  screens: number;
  totalSeats: number;
}

const showtimeSchema = z.object({
  movieId: z.string().min(1, "Movie is required"),
  theaterId: z.string().min(1, "Theater is required"),
  screen: z.string().min(1, "Screen number is required"),
  date: z.date({
    required_error: "Date is required",
  }),
  time: z.string().min(1, "Time is required"),
  seatsAvailable: z.string().min(1, "Available seats is required"),
  seatsTotal: z.string().min(1, "Total seats is required"),
  status: z.enum(["scheduled", "ongoing", "completed", "cancelled"]),
});

export type ShowtimeFormData = z.infer<typeof showtimeSchema>;

interface ShowtimeFormProps {
  defaultValues?: Partial<ShowtimeFormData>;
  onSubmit: (data: ShowtimeFormData) => void;
  isSubmitting?: boolean;
}

const ShowtimeForm: React.FC<ShowtimeFormProps> = ({
  defaultValues,
  onSubmit,
  isSubmitting = false,
}) => {
  const [selectedTheaterId, setSelectedTheaterId] = useState<string>(defaultValues?.theaterId || "");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [theaters, setTheaters] = useState<Theater[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  
  // Fetch movies and theaters from the backend
  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const [moviesData, theatersData] = await Promise.all([
          adminShowtimesAPI.getMoviesForSelection(),
          adminShowtimesAPI.getTheatersForSelection()
        ]);
        setMovies(moviesData);
        setTheaters(theatersData);
        setError("");
      } catch (err) {
        console.error("Error fetching data:", err);
        setError("Failed to load movies and theaters. Please try again.");
        toast.error("Failed to load data");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);
  
  const form = useForm<ShowtimeFormData>({
    resolver: zodResolver(showtimeSchema),
    defaultValues: {
      movieId: "",
      theaterId: "",
      screen: "",
      date: new Date(),
      time: "",
      seatsAvailable: "",
      seatsTotal: "",
      status: "scheduled",
      ...defaultValues,
    },
  });

  const selectedTheater = theaters.find(theater => theater._id === selectedTheaterId);

  const handleTheaterChange = (theaterId: string) => {
    setSelectedTheaterId(theaterId);
    form.setValue("theaterId", theaterId);
    form.setValue("screen", "");
  };

  const handleSubmit = async (data: ShowtimeFormData) => {
    try {
      await onSubmit(data);
      toast.success("Showtime saved successfully!");
    } catch (error) {
      console.error("Error saving showtime:", error);
      toast.error("Failed to save showtime");
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="movieId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Movie</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={isLoading}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a movie" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {isLoading ? (
                      <div className="p-2 text-center text-sm">Loading...</div>
                    ) : error ? (
                      <div className="p-2 text-center text-sm text-red-500">{error}</div>
                    ) : movies.length === 0 ? (
                      <div className="p-2 text-center text-sm">No movies available</div>
                    ) : (
                      movies.map((movie) => (
                        <SelectItem key={movie._id} value={movie._id}>
                          {movie.title}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="theaterId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Theater</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={(value) => handleTheaterChange(value)}
                  disabled={isLoading}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a theater" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {isLoading ? (
                      <div className="p-2 text-center text-sm">Loading...</div>
                    ) : error ? (
                      <div className="p-2 text-center text-sm text-red-500">{error}</div>
                    ) : theaters.length === 0 ? (
                      <div className="p-2 text-center text-sm">No theaters available</div>
                    ) : (
                      theaters.map((theater) => (
                        <SelectItem key={theater._id} value={theater._id}>
                          {theater.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="screen"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Screen</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={!selectedTheaterId || isLoading}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a screen" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {!selectedTheaterId ? (
                      <div className="p-2 text-center text-sm">Select a theater first</div>
                    ) : !selectedTheater?.screens || selectedTheater.screens <= 0 ? (
                      <div className="p-2 text-center text-sm">No screens available</div>
                    ) : (
                      // Generate screen numbers from 1 to the total number of screens
                      Array.from({ length: selectedTheater.screens }, (_, i) => i + 1).map((screen) => (
                        <SelectItem key={screen} value={screen.toString()}>
                          Screen {screen}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full pl-3 text-left font-normal",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value ? (
                          format(field.value, "PPP")
                        ) : (
                          <span>Pick a date</span>
                        )}
                        <Calendar className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      mode="single"
                      selected={field.value}
                      onSelect={field.onChange}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="time"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Time</FormLabel>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <FormControl>
                    <Input className="pl-10" placeholder="e.g. 18:30" {...field} />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="seatsTotal"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Total Seats</FormLabel>
                <FormControl>
                  <Input type="number" min="1" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="seatsAvailable"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Available Seats</FormLabel>
                <FormControl>
                  <Input type="number" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem className="col-span-2 md:col-span-1">
                <FormLabel>Status</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="ongoing">Ongoing</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save Showtime"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default ShowtimeForm;
