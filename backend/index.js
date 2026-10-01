const express = require('express');
const cors = require('cors');
const Razorpay = require('razorpay');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 5000;

// In-memory data store for the backend
const movies = [
  {
    _id: "683612159acc3c7b2cfc465b",
    title: "Avengers: Endgame",
    posterUrl: "https://image.tmdb.org/t/p/w500/or06FN3Dka5tukK1e9sl16pB3iy.jpg",
    backdropUrl: "https://image.tmdb.org/t/p/original/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg",
    duration: 181,
    genre: ["Action", "Adventure", "Science Fiction"],
    releaseDate: "2019-04-26",
    description: "After the devastating events of Avengers: Infinity War, the universe is in ruins."
  }
];

const theaters = [
  { _id: "683616bd4f5338222808afc9", name: "PVR Cinemas", location: "Mumbai", screens: 8 }
];

const showtimes = [
  {
    _id: "683618ef02598391c4ae237f",
    movieId: movies[0],
    theaterId: theaters[0],
    date: "2025-05-27",
    time: "10:00 PM",
    price: 299,
    screen: "Dolby",
    availableSeats: 80,
    totalSeats: 100
  }
];

// Seat locking logic
const seatLayouts = {}; // showtimeId -> layout
const lockedSeats = {}; // showtimeId -> array of locked seats

app.get('/api/movies', (req, res) => res.json({ movies, pagination: { total: 1, page: 1, pages: 1 } }));
app.get('/api/movies/:id', (req, res) => res.json(movies.find(m => m._id === req.params.id) || movies[0]));
app.get('/api/theaters', (req, res) => res.json({ theaters }));
app.get('/api/showtimes', (req, res) => res.json({ showtimes }));
app.get('/api/showtimes/:id', (req, res) => res.json(showtimes.find(s => s._id === req.params.id) || showtimes[0]));

// Home page endpoints
app.get('/api/home', (req, res) => {
  res.json({
    featured: movies,
    nowPlaying: movies,
    promos: [{ id: 1, title: '50% off', code: 'FLEX50', type: 'discount', discount: 50 }],
    genres: ["Action", "Adventure", "Science Fiction"]
  });
});
app.get('/api/home/featured', (req, res) => res.json(movies));
app.get('/api/home/now-playing', (req, res) => res.json(movies));
app.get('/api/home/genres', (req, res) => res.json(["Action", "Adventure", "Science Fiction"]));
app.get('/api/home/promos', (req, res) => res.json([{ id: 1, title: '50% off', code: 'FLEX50', type: 'discount', discount: 50 }]));

// Seat layout endpoint
app.get('/api/showtimes/:id/seats', (req, res) => {
  const showtimeId = req.params.id;
  if (!seatLayouts[showtimeId]) {
    const layout = {};
    const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    rows.forEach(row => {
      layout[row] = {};
      for (let i = 1; i <= 10; i++) {
        layout[row][i] = {
          id: `${row}${i}`,
          status: 'available'
        };
      }
    });
    seatLayouts[showtimeId] = layout;
  }
  res.json({ seatLayout: seatLayouts[showtimeId], price: 299 });
});

app.post('/api/showtimes/:id/lock-seats', (req, res) => {
  const { seats } = req.body;
  const showtimeId = req.params.id;
  const layout = seatLayouts[showtimeId];
  if (!layout) return res.status(404).json({ message: "Showtime not found" });

  const unavailable = [];
  seats.forEach(seatId => {
    const row = seatId.charAt(0);
    const num = seatId.substring(1);
    if (layout[row] && layout[row][num] && layout[row][num].status !== 'available') {
      unavailable.push(seatId);
    }
  });

  if (unavailable.length > 0) {
    return res.status(400).json({ unavailableSeats: unavailable });
  }

  // Lock them
  seats.forEach(seatId => {
    const row = seatId.charAt(0);
    const num = seatId.substring(1);
    layout[row][num].status = 'locked';
  });

  res.json({ message: "Locked", lockedUntil: new Date(Date.now() + 10 * 60000) });
});

app.post('/api/showtimes/:id/reserve-seats', (req, res) => {
  const { seats } = req.body;
  const showtimeId = req.params.id;
  const layout = seatLayouts[showtimeId];
  if (layout) {
    seats.forEach(seatId => {
      const row = seatId.charAt(0);
      const num = seatId.substring(1);
      if (layout[row] && layout[row][num]) {
        layout[row][num].status = 'reserved';
      }
    });
  }
  res.json({ message: "Reserved" });
});

app.post('/api/showtimes/:id/release-seats', (req, res) => {
  const { seats } = req.body;
  const showtimeId = req.params.id;
  const layout = seatLayouts[showtimeId];
  if (layout) {
    seats.forEach(seatId => {
      const row = seatId.charAt(0);
      const num = seatId.substring(1);
      if (layout[row] && layout[row][num]) {
        layout[row][num].status = 'available';
      }
    });
  }
  res.json({ message: "Released" });
});

// Bookings & Payment
const bookings = {};
app.post('/api/bookings/pending', (req, res) => {
  const bookingId = "BKG" + Date.now();
  bookings[bookingId] = { ...req.body, status: 'pending' };
  res.json({ bookingId, ...bookings[bookingId] });
});

app.put('/api/bookings/:id/confirm', (req, res) => {
  if (bookings[req.params.id]) {
    bookings[req.params.id].status = 'confirmed';
    bookings[req.params.id].paymentDetails = req.body;
  }
  res.json({ bookingId: req.params.id, ...bookings[req.params.id] });
});

app.get('/api/users/profile', (req, res) => res.json({ name: "User", email: "user@example.com" }));

// Razorpay
const razorpay = new Razorpay({
  key_id: 'rzp_test_9999999999',
  key_secret: 'dummy_secret'
});

app.post('/api/payments/razorpay/order', async (req, res) => {
  const { amount } = req.body;
  try {
    // Usually you call razorpay.orders.create, but for dummy we just mock the response
    // const order = await razorpay.orders.create({ amount: amount * 100, currency: "INR" });
    res.json({ id: "order_" + Date.now(), amount: amount * 100, currency: "INR" });
  } catch (error) {
    res.status(500).json({ error: "Failed to create order" });
  }
});

// Auth
app.post('/api/users/login', (req, res) => res.json({ token: "fake-jwt-token", name: "User" }));

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
