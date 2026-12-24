const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, registerUser, createAdmin, createShowtime, startCheckout } = require('./helpers');
const { addDays, localDateString } = require('../src/utils/time');

describe('movies, theaters, showtimes, home and analytics', () => {
  let srv;
  let api;
  let admin;
  let movieId;
  let theaterId;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    admin = await createAdmin(api);
  });
  after(() => srv.stop());

  it('admin creates a movie from the admin form shape', async () => {
    const res = await api().post('/api/movies').set(admin.auth).send({
      title: 'Test Film', genre: 'Drama', duration: '2h 35m', releaseDate: '2026-01-10T00:00:00.000Z',
      posterUrl: 'https://example.com/p.jpg', backdropUrl: 'https://example.com/p.jpg', description: 'x', status: 'active', price: '350',
    });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.genre, ['Drama']);
    assert.equal(res.body.duration, '2h 35m');
    assert.equal(res.body.durationMinutes, 155);
    assert.equal(res.body.price, '₹350');
    movieId = res.body._id;
    const bad = await api().post('/api/movies').set(admin.auth).send({ title: '' });
    assert.equal(bad.status, 400);
  });

  it('admin creates a theater from the admin form shape', async () => {
    const res = await api().post('/api/theaters').set(admin.auth).send({
      name: 'Plaza', location: 'Karwar', screens: 3, totalSeats: 600, status: 'active', description: 'Nice', amenities: ['Parking'],
    });
    assert.equal(res.status, 201);
    theaterId = res.body._id;
  });

  it('admin creates showtimes: "₹350" price, 24h time, overlap check, screen check', async () => {
    const date = addDays(localDateString(), 2);
    const res = await api().post('/api/showtimes').set(admin.auth).send({
      movieId, theaterId, screen: '1', date, time: '18:30', availableSeats: 9999, totalSeats: 120, price: '₹350', status: 'scheduled',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.time, '6:30 PM');
    assert.equal(res.body.price, 350);
    assert.equal(res.body.availableSeats, 120, 'availableSeats from the client is ignored');
    assert.equal(res.body.movieId.title, 'Test Film');
    assert.equal(res.body.theaterId.name, 'Plaza');

    const overlap = await api().post('/api/showtimes').set(admin.auth).send({ movieId, theaterId, screen: '1', date, time: '8:00 PM', totalSeats: 100, price: 300 });
    assert.equal(overlap.status, 409);
    const otherScreen = await api().post('/api/showtimes').set(admin.auth).send({ movieId, theaterId, screen: '2', date, time: '8:00 PM', totalSeats: 100, price: 300 });
    assert.equal(otherScreen.status, 201);
    const noScreen = await api().post('/api/showtimes').set(admin.auth).send({ movieId, theaterId, screen: '9', date, time: '8:00 PM', totalSeats: 100, price: 300 });
    assert.equal(noScreen.status, 400);
    const past = await api().post('/api/showtimes').set(admin.auth).send({ movieId, theaterId, screen: '3', date: '2020-01-01', time: '8:00 PM', totalSeats: 100, price: 300 });
    assert.equal(past.status, 400);
    // An ISO timestamp for local midnight in India (what toISOString produces) keeps the Indian date
    const iso = await api().post('/api/showtimes').set(admin.auth).send({
      movieId, theaterId, screen: '3', date: `${addDays(date, -1)}T18:30:00.000Z`, time: '10:00 AM', totalSeats: 100, price: 300,
    });
    assert.equal(iso.status, 201);
    assert.equal(iso.body.date, date);
  });

  it('public lists are plain arrays with the fields the pages read', async () => {
    const movies = await api().get('/api/movies?status=active&genre=Drama');
    assert.ok(Array.isArray(movies.body));
    assert.equal(movies.body[0].title, 'Test Film');
    const genres = await api().get('/api/movies/genres');
    assert.equal(genres.body[0], 'All');
    const theaters = await api().get('/api/theaters?status=active');
    assert.ok(Array.isArray(theaters.body));
    const list = await api().get(`/api/showtimes?movieId=${movieId}`);
    assert.equal(list.body.length, 3);
    assert.equal(list.body[0].movieId._id, movieId);
    const dates = await api().get('/api/showtimes/available-dates');
    assert.ok(dates.body.includes(addDays(localDateString(), 2)));
  });

  it('grouped showtimes and theater showtimes match the Showtimes and TheaterDetails pages', async () => {
    const date = addDays(localDateString(), 2);
    const grouped = await api().get(`/api/showtimes?grouped=true&date=${date}`);
    assert.equal(grouped.body.length, 1);
    const g = grouped.body[0];
    assert.deepEqual(Object.keys(g.theater).sort(), ['_id', 'location', 'name']);
    assert.equal(g.movies[0].movie.title, 'Test Film');
    assert.deepEqual(Object.keys(g.movies[0].times[0]).sort(), ['availableSeats', 'date', 'id', 'price', 'screen', 'status', 'time', 'totalSeats']);
    const byTheater = await api().get(`/api/theaters/${theaterId}/showtimes?date=${date}`);
    assert.equal(byTheater.body[0].times.length, 3);
  });

  it('home returns featuredMovies, nowPlayingMovies, genres and promos', async () => {
    const res = await api().get('/api/home');
    assert.deepEqual(Object.keys(res.body).sort(), ['featuredMovies', 'genres', 'nowPlayingMovies', 'promos']);
    assert.equal(res.body.genres[0], 'All');
    assert.equal(res.body.nowPlayingMovies[0].title, 'Test Film');
  });

  it('returns 404 for unknown and malformed ids', async () => {
    assert.equal((await api().get('/api/movies/000000000000000000000000')).status, 404);
    assert.equal((await api().get('/api/movies/not-an-id')).status, 400);
    assert.equal((await api().get('/api/showtimes/000000000000000000000000')).status, 404);
  });

  it('refuses to delete or reschedule things that have bookings; dashboard shows real revenue', async () => {
    const { movie, theater, showtime } = await createShowtime({ price: 300 });
    const user = await registerUser(api);
    const { booking, order } = await startCheckout(api, user, showtime._id, ['A1', 'A2']);
    const paid = srv.razorpay.pay(order.id);
    assert.equal((await api().put(`/api/bookings/${booking._id}/confirm`).set(user.auth).send(paid)).status, 200);

    assert.equal((await api().delete(`/api/showtimes/${showtime._id}`).set(admin.auth)).status, 409);
    assert.equal((await api().delete(`/api/movies/${movie._id}`).set(admin.auth)).status, 409);
    assert.equal((await api().delete(`/api/theaters/${theater._id}`).set(admin.auth)).status, 409);
    assert.equal((await api().put(`/api/showtimes/${showtime._id}`).set(admin.auth).send({ time: '9:00 PM' })).status, 409);
    const priceChange = await api().put(`/api/showtimes/${showtime._id}`).set(admin.auth).send({ price: 400 });
    assert.equal(priceChange.status, 200);

    const stats = await api().get('/api/admin/dashboard/stats').set(admin.auth);
    const revenue = stats.body.stats.find((s) => s.title === 'Revenue');
    assert.equal(revenue.value, '₹630'); // 2 × 300 + 5% fee
    const top = await api().get('/api/admin/dashboard/top-movies').set(admin.auth);
    assert.equal(top.body[0].title, movie.title);
    assert.equal(top.body[0].tickets, 2);
    const demo = await api().get('/api/admin/dashboard/demographics').set(admin.auth);
    assert.deepEqual(demo.body, [{ name: 'Unknown', value: 100, tickets: 2 }]);
    const sales = await api().get('/api/admin/dashboard/daily-ticket-sales').set(admin.auth);
    assert.equal(sales.body.at(-1).tickets, 2);
    assert.equal(sales.body.at(-1).price, 300);
    const stRev = await api().get(`/api/admin/dashboard/showtime-revenue?startDate=${showtime.date}&endDate=${showtime.date}`).set(admin.auth);
    const row = stRev.body.find((r) => String(r.id) === String(showtime._id));
    assert.equal(row.revenue, 630);
    assert.equal(row.bookedSeats, 2);

    // Cancelling the showtime refunds its customers
    const cancel = await api().put(`/api/showtimes/${showtime._id}`).set(admin.auth).send({ status: 'cancelled' });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.cancelledBookings, 1);
    const history = await api().get('/api/bookings').set(user.auth);
    assert.equal(history.body[0].status, 'cancelled');
    assert.equal(history.body[0].refund.status, 'processed');
  });
});
