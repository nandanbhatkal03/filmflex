const express = require('express');
const v = require('../validators');
const validate = require('../middleware/validate');
const { protect, optionalAuth, requireAdmin } = require('../middleware/auth');
const { authLimiter, passwordLimiter } = require('../middleware/rateLimit');

const users = require('../controllers/userController');
const password = require('../controllers/passwordController');
const movies = require('../controllers/movieController');
const theaters = require('../controllers/theaterController');
const showtimes = require('../controllers/showtimeController');
const seatsCtl = require('../controllers/seatController');
const bookings = require('../controllers/bookingController');
const paymentsCtl = require('../controllers/paymentController');
const home = require('../controllers/homeController');
const admin = require('../controllers/adminController');
const settings = require('../controllers/settingsController');
const catalogSync = require('../controllers/catalogSyncController');

const idParams = validate({ params: v.idParams });

// ---------- /users ----------
const usersRouter = express.Router();
usersRouter.post('/', authLimiter, validate({ body: v.register }), users.register);
usersRouter.post('/login', authLimiter, validate({ body: v.login }), users.login);
usersRouter.post('/admin/login', authLimiter, validate({ body: v.login }), users.adminLogin);
usersRouter.get('/session', protect, users.getSession);
usersRouter.post('/logout', users.logout);
usersRouter.get('/profile', protect, users.getProfile);
usersRouter.put('/profile', protect, validate({ body: v.updateProfile }), users.updateProfile);
usersRouter.put('/profile/password', protect, authLimiter, validate({ body: v.changePassword }), users.changePassword);

// ---------- /password ----------
const passwordRouter = express.Router();
passwordRouter.post('/forgot', passwordLimiter, validate({ body: v.forgot }), password.forgotPassword);
passwordRouter.get('/validate/:token', passwordLimiter, password.validateToken);
passwordRouter.post('/reset', passwordLimiter, validate({ body: v.resetPassword }), password.resetPassword);

// ---------- /movies ----------
const moviesRouter = express.Router();
moviesRouter.get('/', validate({ query: v.movieQuery }), movies.listMovies);
moviesRouter.get('/genres', movies.listGenres);
moviesRouter.get('/:id', idParams, movies.getMovie);
moviesRouter.post('/', requireAdmin, validate({ body: v.createMovie }), movies.createMovie);
moviesRouter.put('/:id', requireAdmin, idParams, validate({ body: v.updateMovie }), movies.updateMovie);
moviesRouter.delete('/:id', requireAdmin, idParams, movies.deleteMovie);

// ---------- /theaters ----------
const theatersRouter = express.Router();
theatersRouter.get('/', validate({ query: v.theaterQuery }), theaters.listTheaters);
theatersRouter.get('/:id', idParams, theaters.getTheater);
theatersRouter.get('/:id/showtimes', idParams, validate({ query: v.theaterShowtimesQuery }), theaters.theaterShowtimes);
theatersRouter.post('/', requireAdmin, validate({ body: v.createTheater }), theaters.createTheater);
theatersRouter.put('/:id', requireAdmin, idParams, validate({ body: v.updateTheater }), theaters.updateTheater);
theatersRouter.delete('/:id', requireAdmin, idParams, theaters.deleteTheater);

// ---------- /showtimes ----------
const showtimesRouter = express.Router();
showtimesRouter.get('/', validate({ query: v.showtimeQuery }), showtimes.listShowtimes);
showtimesRouter.get('/available-dates', showtimes.availableDates);
showtimesRouter.get('/date-range', validate({ query: v.dateRangeQuery }), showtimes.dateRange);
showtimesRouter.get('/:id', idParams, showtimes.getShowtime);
showtimesRouter.post('/', requireAdmin, validate({ body: v.createShowtime }), showtimes.createShowtime);
showtimesRouter.put('/:id', requireAdmin, idParams, validate({ body: v.updateShowtime }), showtimes.updateShowtime);
showtimesRouter.delete('/:id', requireAdmin, idParams, showtimes.deleteShowtime);
// seats
showtimesRouter.get('/:id/seats', optionalAuth, idParams, seatsCtl.getSeatLayout);
showtimesRouter.post('/:id/lock-seats', optionalAuth, idParams, validate({ body: v.seatsBody }), seatsCtl.lockSeats);
showtimesRouter.post('/:id/release-seats', optionalAuth, idParams, validate({ body: v.seatsBody }), seatsCtl.releaseSeats);
showtimesRouter.post('/:id/reserve-seats', protect, idParams, validate({ body: v.seatsBody }), seatsCtl.reserveSeats);

// ---------- /bookings ----------
const bookingsRouter = express.Router();
bookingsRouter.get('/', protect, validate({ query: v.pageOnlyQuery }), bookings.listMine);
bookingsRouter.post('/quote', optionalAuth, validate({ body: v.quoteBody }), bookings.quote);
bookingsRouter.post('/pending', protect, validate({ body: v.createBooking }), bookings.createPending);
bookingsRouter.post('/', protect, validate({ body: v.createBooking }), bookings.createPending);
bookingsRouter.post('/guest', optionalAuth, validate({ body: v.createBooking }), bookings.createGuest);
bookingsRouter.get('/confirmation/:code', optionalAuth, validate({ params: v.codeParams }), bookings.byCode);
bookingsRouter.put('/:id/cancel-pending', optionalAuth, idParams, bookings.cancelPending);
bookingsRouter.put('/:id/cancel', protect, idParams, bookings.cancel);
bookingsRouter.get('/:id', protect, idParams, bookings.getById);

// ---------- /payments ----------
const paymentsRouter = express.Router();
// Bookings are confirmed only by the signed Stripe webhook (mounted in app.js with a raw body).
paymentsRouter.post('/checkout-session', optionalAuth, validate({ body: v.checkoutBody }), paymentsCtl.createCheckoutSession);

// ---------- /home ----------
const homeRouter = express.Router();
homeRouter.get('/', home.getHome);
homeRouter.get('/featured', home.getFeatured);
homeRouter.get('/now-playing', home.getNowPlaying);
homeRouter.get('/genres', home.getGenres);
homeRouter.get('/promos', home.getPromos);

// ---------- /admin (all admin-only) ----------
const adminRouter = express.Router();
adminRouter.use(requireAdmin);
const range = validate({ query: v.optionalDateRangeQuery });
adminRouter.get('/dashboard/stats', admin.stats);
adminRouter.get('/dashboard/revenue', admin.revenue);
adminRouter.get('/dashboard/genres', admin.genres);
adminRouter.get('/dashboard/theater-occupancy', admin.theaterOccupancy);
adminRouter.get('/dashboard/top-movies', admin.topMovies);
adminRouter.get('/dashboard/monthly-revenue', admin.monthlyRevenue);
adminRouter.get('/dashboard/demographics', admin.demographics);
adminRouter.get('/dashboard/weekly-trends', admin.weeklyTrends);
adminRouter.get('/dashboard/daily-ticket-sales', range, admin.dailyTicketSales);
adminRouter.get('/dashboard/movie-revenue', range, admin.movieRevenue);
adminRouter.get('/dashboard/showtime-revenue', range, admin.showtimeRevenue);
adminRouter.get('/dashboard/historical-revenue', admin.historicalRevenue);
adminRouter.get('/catalog/status', catalogSync.status);
adminRouter.post('/catalog/import-tmdb', catalogSync.importTmdb);
adminRouter.post('/catalog/rebuild-schedule', catalogSync.rebuildSchedule);

// ---------- /settings (all admin-only) ----------
const settingsRouter = express.Router();
settingsRouter.use(requireAdmin);
settingsRouter.get('/', settings.getAll);
settingsRouter.put('/general', validate({ body: v.generalSettings }), settings.updateGeneral);
settingsRouter.put('/features', validate({ body: v.featureSettings }), settings.updateFeatures);
settingsRouter.put('/notifications', validate({ body: v.notificationSettings }), settings.updateNotifications);
settingsRouter.put('/payment', validate({ body: v.paymentSettings }), settings.updatePayment);
settingsRouter.post('/reset', settings.reset);

const api = express.Router();
// Per-user answers must not be stored by the browser or a proxy (no 304s of someone's session).
const noStore = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};
api.use('/users', noStore, usersRouter);
api.use('/password', passwordRouter);
api.use('/movies', moviesRouter);
api.use('/theaters', theatersRouter);
api.use('/showtimes', showtimesRouter);
api.use('/bookings', noStore, bookingsRouter);
api.use('/payments', noStore, paymentsRouter);
api.use('/home', homeRouter);
api.use('/admin', noStore, adminRouter);
api.use('/settings', noStore, settingsRouter);

module.exports = api;
