// Mock data for testing seat selection functionality

export const mockShowtime = {
  _id: "683618ef02598391c4ae237f",
  movieId: {
    _id: "683612159acc3c7b2cfc465b",
    title: "Avengers: Endgame",
    posterUrl: "https://image.tmdb.org/t/p/w500/or06FN3Dka5tukK1e9sl16pB3iy.jpg",
    backdropUrl: "https://image.tmdb.org/t/p/original/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg",
    duration: 181,
    genre: ["Action", "Adventure", "Science Fiction"],
    releaseDate: "2019-04-26",
    description: "After the devastating events of Avengers: Infinity War, the universe is in ruins. With the help of remaining allies, the Avengers assemble once more in order to reverse Thanos' actions and restore balance to the universe."
  },
  theaterId: {
    _id: "683616bd4f5338222808afc9",
    name: "PVR Cinemas",
    location: "Mumbai",
    screens: 8
  },
  date: "2025-05-27",
  time: "10:00 PM",
  price: "12.99",
  screen: "Dolby",
  availableSeats: 78,
  totalSeats: 119,
  seatLayout: {},
  reservedSeats: [],
  lockedSeats: []
};

export const generateSeatLayout = () => {
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const seatsPerRow = 10;
  const seatLayout: any = {};
  
  rows.forEach(row => {
    seatLayout[row] = {};
    for (let i = 1; i <= seatsPerRow; i++) {
      const seatId = `${row}${i}`;
      seatLayout[row][i] = {
        id: seatId,
        status: Math.random() > 0.8 ? 'reserved' : 'available'
      };
    }
  });
  
  return {
    showtimeId: mockShowtime._id,
    seatLayout: seatLayout,
    price: mockShowtime.price
  };
};
