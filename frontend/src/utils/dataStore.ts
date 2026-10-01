
import { seedMovies, seedTheaters, seedShowtimes, Movie, Theater, Showtime } from "@/data/seedData";

// Local storage keys
const MOVIES_STORAGE_KEY = 'filmflex_movies';
const THEATERS_STORAGE_KEY = 'filmflex_theaters';
const SHOWTIMES_STORAGE_KEY = 'filmflex_showtimes';

// Initialize data from localStorage or use seed data
const initializeData = <T>(storageKey: string, seedData: T[]): T[] => {
  const stored = localStorage.getItem(storageKey);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (error) {
      console.error(`Error parsing stored data for ${storageKey}:`, error);
    }
  }
  // Store seed data initially
  localStorage.setItem(storageKey, JSON.stringify(seedData));
  return seedData;
};

// Data store class
class DataStore {
  private movies: Movie[] = [];
  private theaters: Theater[] = [];
  private showtimes: Showtime[] = [];

  constructor() {
    this.movies = initializeData(MOVIES_STORAGE_KEY, seedMovies);
    this.theaters = initializeData(THEATERS_STORAGE_KEY, seedTheaters);
    this.showtimes = initializeData(SHOWTIMES_STORAGE_KEY, seedShowtimes);
  }

  // Movies
  getMovies(): Movie[] {
    return this.movies;
  }

  getMovie(id: string): Movie | undefined {
    return this.movies.find(movie => movie.id === id);
  }

  addMovie(movie: Movie): void {
    this.movies.push(movie);
    this.saveMovies();
  }

  updateMovie(id: string, updatedMovie: Partial<Movie>): void {
    const index = this.movies.findIndex(movie => movie.id === id);
    if (index !== -1) {
      this.movies[index] = { ...this.movies[index], ...updatedMovie };
      this.saveMovies();
    }
  }

  deleteMovie(id: string): void {
    this.movies = this.movies.filter(movie => movie.id !== id);
    // Also remove related showtimes
    this.showtimes = this.showtimes.filter(showtime => showtime.movieId !== id);
    this.saveMovies();
    this.saveShowtimes();
  }

  private saveMovies(): void {
    localStorage.setItem(MOVIES_STORAGE_KEY, JSON.stringify(this.movies));
  }

  // Theaters
  getTheaters(): Theater[] {
    return this.theaters;
  }

  getTheater(id: string): Theater | undefined {
    return this.theaters.find(theater => theater.id === id);
  }

  addTheater(theater: Theater): void {
    this.theaters.push(theater);
    this.saveTheaters();
  }

  updateTheater(id: string, updatedTheater: Partial<Theater>): void {
    const index = this.theaters.findIndex(theater => theater.id === id);
    if (index !== -1) {
      this.theaters[index] = { ...this.theaters[index], ...updatedTheater };
      this.saveTheaters();
    }
  }

  deleteTheater(id: string): void {
    this.theaters = this.theaters.filter(theater => theater.id !== id);
    // Also remove related showtimes
    this.showtimes = this.showtimes.filter(showtime => showtime.theaterId !== id);
    this.saveTheaters();
    this.saveShowtimes();
  }

  private saveTheaters(): void {
    localStorage.setItem(THEATERS_STORAGE_KEY, JSON.stringify(this.theaters));
  }

  // Showtimes
  getShowtimes(): Showtime[] {
    return this.showtimes;
  }

  getShowtime(id: string): Showtime | undefined {
    return this.showtimes.find(showtime => showtime.id === id);
  }

  getShowtimesByMovie(movieId: string): Showtime[] {
    return this.showtimes.filter(showtime => showtime.movieId === movieId);
  }

  getShowtimesByTheater(theaterId: string): Showtime[] {
    return this.showtimes.filter(showtime => showtime.theaterId === theaterId);
  }

  addShowtime(showtime: Showtime): void {
    this.showtimes.push(showtime);
    this.saveShowtimes();
  }

  updateShowtime(id: string, updatedShowtime: Partial<Showtime>): void {
    const index = this.showtimes.findIndex(showtime => showtime.id === id);
    if (index !== -1) {
      this.showtimes[index] = { ...this.showtimes[index], ...updatedShowtime };
      this.saveShowtimes();
    }
  }

  deleteShowtime(id: string): void {
    this.showtimes = this.showtimes.filter(showtime => showtime.id !== id);
    this.saveShowtimes();
  }

  private saveShowtimes(): void {
    localStorage.setItem(SHOWTIMES_STORAGE_KEY, JSON.stringify(this.showtimes));
  }

  // Utility method to refresh data from localStorage
  refreshData(): void {
    this.movies = initializeData(MOVIES_STORAGE_KEY, seedMovies);
    this.theaters = initializeData(THEATERS_STORAGE_KEY, seedTheaters);
    this.showtimes = initializeData(SHOWTIMES_STORAGE_KEY, seedShowtimes);
  }
}

// Create singleton instance
export const dataStore = new DataStore();
