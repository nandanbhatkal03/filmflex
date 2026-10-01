export interface Movie {
  id: string;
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
  trailer: string;
}

export interface Theater {
  id: string;
  name: string;
  location: string;
  screens: string;
  capacity: string;
  status: "active" | "maintenance" | "closed";
  description: string;
  amenities: string[];
  established: string;
  seatingTypes: string[];
  imageUrl: string;
}

export interface Showtime {
  id: string;
  movieId: string;
  theaterId: string;
  date: string;
  time: string;
  price: string;
  screen: string;
  availableSeats: number;
}

export const seedMovies: Movie[] = [
  {
    id: "1",
    title: "Interstellar",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BZjdkOTU3MDktN2IxOS00OGEyLWFmMjktY2FiMmZkNWIyODZiXkEyXkFqcGdeQXVyMTMxODk2OTU@._V1_.jpg",
    backdropUrl: "https://m.media-amazon.com/images/M/MV5BMjA3NTEwOTMxMV5BMl5BanBnXkFtZTgwMjMyODgxMzE@._V1_.jpg",
    duration: "2h 49m",
    genre: ["Sci-Fi", "Adventure", "Drama"],
    releaseDate: new Date("2014-11-07"),
    status: "active",
    description: "In Earth's future, a global crop blight and second Dust Bowl are slowly rendering the planet uninhabitable. Professor Brand, a brilliant NASA physicist, is working on plans to save mankind by transporting Earth's population to a new home via a wormhole.",
    price: "₹350",
    director: "Christopher Nolan",
    cast: ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain", "Michael Caine"],
    rating: 8.6,
    trailer: "https://www.youtube.com/embed/2LqzF5WauAw"
  },
  {
    id: "2",
    title: "Inception",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_.jpg",
    backdropUrl: "https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_.jpg",
    duration: "2h 28m",
    genre: ["Action", "Sci-Fi", "Thriller"],
    releaseDate: new Date("2010-07-16"),
    status: "active",
    description: "Dom Cobb is a skilled thief, the absolute best in the dangerous art of extraction, stealing valuable secrets from deep within the subconscious during the dream state, when the mind is at its most vulnerable.",
    price: "₹400",
    director: "Christopher Nolan",
    cast: ["Leonardo DiCaprio", "Marion Cotillard", "Tom Hardy", "Ellen Page"],
    rating: 8.8,
    trailer: "https://www.youtube.com/embed/YoHD9XEInc0"
  },
  {
    id: "3",
    title: "The Dark Knight",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_.jpg",
    backdropUrl: "https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_.jpg",
    duration: "2h 32m",
    genre: ["Action", "Crime", "Drama"],
    releaseDate: new Date("2008-07-18"),
    status: "active",
    description: "When the menace known as the Joker wreaks havoc and chaos on the people of Gotham, Batman must accept one of the greatest psychological and physical tests of his ability to fight injustice.",
    price: "₹350",
    director: "Christopher Nolan",
    cast: ["Christian Bale", "Heath Ledger", "Aaron Eckhart", "Michael Caine"],
    rating: 9.0,
    trailer: "https://www.youtube.com/embed/EXeTwQWrcwY"
  },
  {
    id: "4",
    title: "Pulp Fiction",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BNGNhMDIzZTUtNTBlZi00MTRlLWFjM2ItYzViMjE3YzI5MjljXkEyXkFqcGdeQXVyNzkwMjQ5NzM@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5",
    duration: "2h 34m",
    genre: ["Crime", "Drama"],
    releaseDate: new Date("1994-10-14"),
    status: "active",
    description: "The lives of two mob hitmen, a boxer, a gangster and his wife, and a pair of diner bandits intertwine in four tales of violence and redemption.",
    price: "₹300",
    director: "Quentin Tarantino",
    cast: ["John Travolta", "Samuel L. Jackson", "Uma Thurman", "Bruce Willis"],
    rating: 8.9,
    trailer: "https://www.youtube.com/embed/s7EdQ4FqbhY"
  },
  {
    id: "5",
    title: "Dune",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BN2FjNmEyNWMtYzM0ZS00NjIyLTg5YzYtYThlMGVjNzE1OGViXkEyXkFqcGdeQXVyMTkxNjUyNQ@@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1482938289607-e9573fc25ebb",
    duration: "2h 35m",
    genre: ["Sci-Fi", "Adventure", "Drama"],
    releaseDate: new Date("2021-10-22"),
    status: "active",
    description: "Paul Atreides, a brilliant and gifted young man born into a great destiny beyond his understanding, must travel to the most dangerous planet in the universe to ensure the future of his family and his people.",
    price: "₹450",
    director: "Denis Villeneuve",
    cast: ["Timothée Chalamet", "Rebecca Ferguson", "Oscar Isaac", "Josh Brolin"],
    rating: 8.0,
    trailer: "https://www.youtube.com/embed/n9xhJrPXop4"
  },
  {
    id: "6",
    title: "The Matrix",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BNzQzOTk3OTAtNDQ0Zi00ZTVkLWI0MTEtMDllZjNkYzNjNTc4L2ltYWdlXkEyXkFqcGdeQXVyNjU0OTQ0OTY@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5",
    duration: "2h 16m",
    genre: ["Action", "Sci-Fi"],
    releaseDate: new Date("1999-03-31"),
    status: "active",
    description: "A computer programmer is led to fight an underground war against powerful computers who have constructed his entire reality with a system called the Matrix.",
    price: "₹350",
    director: "The Wachowskis",
    cast: ["Keanu Reeves", "Laurence Fishburne", "Carrie-Anne Moss", "Hugo Weaving"],
    rating: 8.7,
    trailer: "https://www.youtube.com/embed/vKQi3bBA1y8"
  },
  {
    id: "7",
    title: "Blade Runner",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BNzQzMzJhZTEtOWM4NS00MTdhLTg0YjgtMjM4MDRkZjUwZDBlXkEyXkFqcGdeQXVyNjU0OTQ0OTY@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1460574283810-2aab119d8511",
    duration: "1h 57m",
    genre: ["Sci-Fi", "Thriller"],
    releaseDate: new Date("1982-06-25"),
    status: "active",
    description: "A blade runner must pursue and terminate four replicants who stole a ship in space, and have returned to the earth seeking their creator.",
    price: "₹300",
    director: "Ridley Scott",
    cast: ["Harrison Ford", "Rutger Hauer", "Sean Young", "Edward James Olmos"],
    rating: 8.1,
    trailer: "https://www.youtube.com/embed/gCcx85zbxz4"
  },
  {
    id: "8",
    title: "Avatar",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BMTYwOTEwNjAzMl5BMl5BanBnXkFtZTcwODc5MTUwMw@@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1506744038136-46273834b3fb",
    duration: "2h 42m",
    genre: ["Action", "Adventure", "Fantasy"],
    releaseDate: new Date("2009-12-18"),
    status: "active",
    description: "A paraplegic Marine dispatched to the moon Pandora on a unique mission becomes torn between following his orders and protecting the world he feels is his home.",
    price: "₹500",
    director: "James Cameron",
    cast: ["Sam Worthington", "Zoe Saldana", "Sigourney Weaver", "Stephen Lang"],
    rating: 7.8,
    trailer: "https://www.youtube.com/embed/5PSNL1qE6VY"
  },
  {
    id: "9",
    title: "The Godfather",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BM2MyNjYxNmUtYTAwNi00MTYxLWJmNWYtYzZlODY3ZTk3OTFlXkEyXkFqcGdeQXVyNzkwMjQ5NzM@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1494891848038-7bd202a2afeb",
    duration: "2h 55m",
    genre: ["Crime", "Drama"],
    releaseDate: new Date("1972-03-24"),
    status: "active",
    description: "The aging patriarch of an organized crime dynasty transfers control of his clandestine empire to his reluctant son.",
    price: "₹350",
    director: "Francis Ford Coppola",
    cast: ["Marlon Brando", "Al Pacino", "James Caan", "Diane Keaton"],
    rating: 9.2,
    trailer: "https://www.youtube.com/embed/sY1S34973zA"
  },
  {
    id: "10",
    title: "Goodfellas",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BY2NkZjEzMDgtN2RjYy00YzM1LWI4ZmQtMjA4YTQyYzBkOTNhXkEyXkFqcGdeQXVyNzkwMjQ5NzM@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1487958449943-2429e8be8625",
    duration: "2h 26m",
    genre: ["Biography", "Crime", "Drama"],
    releaseDate: new Date("1990-09-21"),
    status: "active",
    description: "The story of Henry Hill and his life in the mob, covering his relationship with his wife Karen Hill and his mob partners Jimmy Conway and Tommy DeVito.",
    price: "₹300",
    director: "Martin Scorsese",
    cast: ["Robert De Niro", "Ray Liotta", "Joe Pesci", "Lorraine Bracco"],
    rating: 8.7,
    trailer: "https://www.youtube.com/embed/qo5jJpHtI1Y"
  },
  {
    id: "11",
    title: "The Shawshank Redemption",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BMDFkYTc0MGEtZmNhMC00ZDIzLWFmNTEtODM1ZmRlYWMwMWFmXkEyXkFqcGdeQXVyMTMxODk2OTU@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1433086966358-54859d0ed716",
    duration: "2h 22m",
    genre: ["Drama"],
    releaseDate: new Date("1994-09-23"),
    status: "active",
    description: "Two imprisoned men bond over a number of years, finding solace and eventual redemption through acts of common decency.",
    price: "₹350",
    director: "Frank Darabont",
    cast: ["Tim Robbins", "Morgan Freeman", "Bob Gunton", "William Sadler"],
    rating: 9.3,
    trailer: "https://www.youtube.com/embed/6hB3S9bIaco"
  },
  {
    id: "12",
    title: "Forrest Gump",
    posterUrl: "https://m.media-amazon.com/images/M/MV5BNWIwODRlZTUtY2U3ZS00Yzg1LWJhNzYtMmZiYmEyNmU1NjMzXkEyXkFqcGdeQXVyMTQxNzMzNDI@._V1_.jpg",
    backdropUrl: "https://images.unsplash.com/photo-1518005020951-eccb494ad742",
    duration: "2h 22m",
    genre: ["Drama", "Romance"],
    releaseDate: new Date("1994-07-06"),
    status: "active",
    description: "The presidencies of Kennedy and Johnson, the events of Vietnam, Watergate and other historical events unfold through the perspective of an Alabama man with an IQ of 75.",
    price: "₹350",
    director: "Robert Zemeckis",
    cast: ["Tom Hanks", "Robin Wright", "Gary Sinise", "Sally Field"],
    rating: 8.8,
    trailer: "https://www.youtube.com/embed/bLvqoHBptjg"
  }
];

export const seedTheaters: Theater[] = [
  {
    id: "1",
    name: "Miraj Cinemas: Geetanjali Theaters",
    location: "Karwar, Uttara Kannada",
    screens: "8",
    capacity: "1600",
    status: "active",
    description: "Miraj Cinemas at Geetanjali Theaters is a premium multiplex offering state-of-the-art facilities with the latest projection and sound technology. Located in the heart of Karwar, it provides a world-class cinema experience.",
    amenities: ["Air Conditioning", "Dolby Atmos", "Recliner Seats", "Food Court", "Parking", "Wheelchair Access"],
    established: "2018",
    seatingTypes: ["Premium", "Standard", "Recliner"],
    imageUrl: "https://images.unsplash.com/photo-1487958449943-2429e8be8625"
  },
  {
    id: "2",
    name: "Arjun Theaters",
    location: "Karwar, Uttara Kannada",
    screens: "6",
    capacity: "1200",
    status: "active",
    description: "Arjun Theaters is one of the oldest and most beloved cinema halls in Karwar. Known for its excellent sound quality and comfortable seating, it has been entertaining movie lovers for decades.",
    amenities: ["Air Conditioning", "Digital Sound", "Comfortable Seating", "Snack Bar", "Parking"],
    established: "1995",
    seatingTypes: ["Balcony", "Dress Circle", "Stall"],
    imageUrl: "https://images.unsplash.com/photo-1460574283810-2aab119d8511"
  }
];

export const seedShowtimes: Showtime[] = [
  // Interstellar showtimes
  { id: "st1", movieId: "1", theaterId: "1", date: "2024-01-20", time: "10:00 AM", price: "₹350", screen: "Screen 1", availableSeats: 150 },
  { id: "st2", movieId: "1", theaterId: "1", date: "2024-01-20", time: "2:30 PM", price: "₹350", screen: "Screen 1", availableSeats: 150 },
  { id: "st3", movieId: "1", theaterId: "1", date: "2024-01-20", time: "6:00 PM", price: "₹450", screen: "Screen 1", availableSeats: 150 },
  { id: "st4", movieId: "1", theaterId: "2", date: "2024-01-20", time: "11:00 AM", price: "₹300", screen: "Screen 1", availableSeats: 200 },
  
  // Inception showtimes
  { id: "st5", movieId: "2", theaterId: "1", date: "2024-01-20", time: "11:30 AM", price: "₹400", screen: "Screen 2", availableSeats: 180 },
  { id: "st6", movieId: "2", theaterId: "1", date: "2024-01-20", time: "4:00 PM", price: "₹400", screen: "Screen 2", availableSeats: 180 },
  { id: "st7", movieId: "2", theaterId: "2", date: "2024-01-20", time: "3:00 PM", price: "₹350", screen: "Screen 2", availableSeats: 200 },
  
  // The Dark Knight showtimes
  { id: "st8", movieId: "3", theaterId: "1", date: "2024-01-20", time: "1:00 PM", price: "₹350", screen: "Screen 3", availableSeats: 160 },
  { id: "st9", movieId: "3", theaterId: "2", date: "2024-01-20", time: "7:30 PM", price: "₹400", screen: "Screen 1", availableSeats: 200 },
  
  // Pulp Fiction showtimes
  { id: "st10", movieId: "4", theaterId: "1", date: "2024-01-20", time: "9:00 PM", price: "₹300", screen: "Screen 4", availableSeats: 140 },
  { id: "st11", movieId: "4", theaterId: "2", date: "2024-01-20", time: "5:30 PM", price: "₹280", screen: "Screen 3", availableSeats: 180 },
  
  // Dune showtimes
  { id: "st12", movieId: "5", theaterId: "1", date: "2024-01-20", time: "12:30 PM", price: "₹450", screen: "Screen 5", availableSeats: 160 },
  { id: "st13", movieId: "5", theaterId: "2", date: "2024-01-20", time: "8:15 PM", price: "₹420", screen: "Screen 4", availableSeats: 190 },
  
  // The Matrix showtimes
  { id: "st14", movieId: "6", theaterId: "1", date: "2024-01-20", time: "3:15 PM", price: "₹350", screen: "Screen 6", availableSeats: 170 },
  { id: "st15", movieId: "6", theaterId: "2", date: "2024-01-20", time: "10:45 PM", price: "₹320", screen: "Screen 5", availableSeats: 150 },
  
  // Blade Runner showtimes
  { id: "st16", movieId: "7", theaterId: "1", date: "2024-01-20", time: "5:45 PM", price: "₹300", screen: "Screen 7", availableSeats: 130 },
  { id: "st17", movieId: "7", theaterId: "2", date: "2024-01-20", time: "1:15 PM", price: "₹280", screen: "Screen 6", availableSeats: 160 },
  
  // Avatar showtimes
  { id: "st18", movieId: "8", theaterId: "1", date: "2024-01-20", time: "7:00 PM", price: "₹500", screen: "Screen 8", availableSeats: 120 },
  { id: "st19", movieId: "8", theaterId: "2", date: "2024-01-20", time: "4:30 PM", price: "₹480", screen: "Screen 7", availableSeats: 140 },
  
  // The Godfather showtimes
  { id: "st20", movieId: "9", theaterId: "1", date: "2024-01-20", time: "8:30 PM", price: "₹350", screen: "Screen 2", availableSeats: 180 },
  { id: "st21", movieId: "9", theaterId: "2", date: "2024-01-20", time: "2:45 PM", price: "₹330", screen: "Screen 8", availableSeats: 170 },
  
  // Goodfellas showtimes
  { id: "st22", movieId: "10", theaterId: "1", date: "2024-01-20", time: "10:15 PM", price: "₹300", screen: "Screen 3", availableSeats: 160 },
  { id: "st23", movieId: "10", theaterId: "2", date: "2024-01-20", time: "6:15 PM", price: "₹290", screen: "Screen 2", availableSeats: 200 },
  
  // The Shawshank Redemption showtimes
  { id: "st24", movieId: "11", theaterId: "1", date: "2024-01-20", time: "9:45 AM", price: "₹350", screen: "Screen 4", availableSeats: 140 },
  { id: "st25", movieId: "11", theaterId: "2", date: "2024-01-20", time: "12:00 PM", price: "₹320", screen: "Screen 1", availableSeats: 200 },
  
  // Forrest Gump showtimes
  { id: "st26", movieId: "12", theaterId: "1", date: "2024-01-20", time: "11:15 PM", price: "₹350", screen: "Screen 5", availableSeats: 160 },
  { id: "st27", movieId: "12", theaterId: "2", date: "2024-01-20", time: "9:30 AM", price: "₹320", screen: "Screen 3", availableSeats: 180 }
];
