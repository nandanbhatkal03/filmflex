/**
 * API contracts: every route answers with the shape src/contracts declares.
 *
 * One walk through the whole API (public pages, a customer who books, pays, reserves and
 * cancels, a guest, and an admin) checks each success response against its strict schema,
 * so a renamed, missing, mistyped or leaked field fails here. A final check makes sure the
 * contract table covers every route in src/routes, and that this walk exercised all of them.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startTestServer, registerUser, createAdmin, createShowtime, startCheckout, payAndNotify, customer, Promo, Showtime } = require('./helpers');
const User = require('../src/models/User');
const contracts = require('../src/contracts');
const tmdb = require('../src/services/tmdbService');
const { config } = require('../src/config/env');
const { sha256 } = require('../src/utils/tokens');
const { localDateString, addDays } = require('../src/utils/time');

const { endpoints, ApiErrorBody } = contracts;

/** "METHOD /api/..." for every route: the routers in src/routes plus the few defined in app.js. */
function declaredRoutes() {
  const src = fs.readFileSync(path.join(__dirname, '../src/routes/index.js'), 'utf8');
  const mounts = Object.fromEntries([...src.matchAll(/api\.use\('([^']+)',[^\n]*?(\w+Router)\)/g)].map((m) => [m[2], m[1]]));
  const routes = [...src.matchAll(/(\w+Router)\.(get|post|put|patch|delete)\('([^']*)'/g)].map(([, router, method, p]) => {
    assert.ok(mounts[router], `router ${router} is not mounted under /api`);
    return `${method.toUpperCase()} /api${mounts[router]}${p === '/' ? '' : p}`;
  });
  const app = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
  for (const [, method, p] of app.matchAll(/app\.(get|post|put|patch|delete)\('(\/api\/[^']*)'/g)) routes.push(`${method.toUpperCase()} ${p}`);
  return routes;
}

describe('API contracts', () => {
  let srv;
  let api;
  let fake;
  const covered = new Set();

  /** Checks a response's status and body against the contract for `route`. */
  function check(route, res, { status = 200, allowEmpty = false } = {}) {
    assert.ok(endpoints[route], `no contract for ${route}`);
    assert.equal(res.status, status, `${route}: expected ${status}, got ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    const parsed = endpoints[route].safeParse(res.body);
    assert.ok(parsed.success, `${route} does not match its contract:\n${parsed.error && JSON.stringify(parsed.error.issues.slice(0, 5), null, 2)}`);
    if (Array.isArray(res.body) && !allowEmpty) assert.ok(res.body.length > 0, `${route}: empty list, so its items were not checked`);
    covered.add(route);
    return res.body;
  }

  function checkError(res, status) {
    assert.equal(res.status, status, JSON.stringify(res.body));
    const parsed = ApiErrorBody.safeParse(res.body);
    assert.ok(parsed.success, `error body does not match ApiErrorBody: ${JSON.stringify(res.body)}`);
  }

  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    fake = srv.stripe;
    await srv.reset();
  });
  after(() => srv.stop());

  it('every response matches its contract', async () => {
    const admin = await createAdmin(api);
    const { movie, theater, showtime } = await createShowtime({ price: 250, totalSeats: 100, daysAhead: 3 });
    const sid = showtime._id;
    await Promo.create({ code: 'SAVE10', title: 'Save 10%', type: 'discount', discount: 10, note: 'Online only' });

    // ---- public
    check('GET /api/health', await api().get('/api/health'));
    check('GET /api/health/live', await api().get('/api/health/live'));
    check('GET /api/health/ready', await api().get('/api/health/ready'));
    check('GET /api/csrf', await api().get('/api/csrf'));
    check('GET /api/home', await api().get('/api/home'));
    check('GET /api/home/featured', await api().get('/api/home/featured'));
    check('GET /api/home/now-playing', await api().get('/api/home/now-playing'));
    check('GET /api/home/genres', await api().get('/api/home/genres'));
    check('GET /api/home/promos', await api().get('/api/home/promos'));
    check('GET /api/movies', await api().get('/api/movies'));
    check('GET /api/movies/genres', await api().get('/api/movies/genres'));
    check('GET /api/movies/:id', await api().get(`/api/movies/${movie._id}`));
    check('GET /api/theaters', await api().get('/api/theaters'));
    check('GET /api/theaters/:id', await api().get(`/api/theaters/${theater._id}`));
    check('GET /api/theaters/:id/showtimes', await api().get(`/api/theaters/${theater._id}/showtimes`).query({ date: showtime.date }));
    check('GET /api/showtimes', await api().get('/api/showtimes'));
    const grouped = check('GET /api/showtimes', await api().get('/api/showtimes').query({ grouped: 'true', date: showtime.date }));
    assert.ok(contracts.TheaterShowtimes.safeParse(grouped[0]).success, 'grouped=true answers with TheaterShowtimes');
    check('GET /api/showtimes/available-dates', await api().get('/api/showtimes/available-dates'));
    check('GET /api/showtimes/date-range', await api().get('/api/showtimes/date-range').query({ startDate: localDateString(), endDate: addDays(localDateString(), 7) }));
    check('GET /api/showtimes/:id', await api().get(`/api/showtimes/${sid}`));
    check('GET /api/showtimes/:id/seats', await api().get(`/api/showtimes/${sid}/seats`));

    // ---- a customer
    const alice = check('POST /api/users', await api().post('/api/users').send({ name: 'Alice', email: 'alice@example.com', password: 'secret123' }), { status: 201 });
    assert.equal(alice.email, 'alice@example.com');
    const login = await api().post('/api/users/login').send({ email: 'alice@example.com', password: 'secret123' });
    check('POST /api/users/login', login);
    const user = await registerUser(api, { name: 'Bob' });
    check('GET /api/users/session', await api().get('/api/users/session').set(user.auth));
    check('GET /api/users/profile', await api().get('/api/users/profile').set(user.auth));
    check('PUT /api/users/profile', await api().put('/api/users/profile').set(user.auth).send({ location: 'Karwar', dateOfBirth: '1990-05-01' }));

    check('POST /api/showtimes/:id/lock-seats', await api().post(`/api/showtimes/${sid}/lock-seats`).set(user.auth).send({ seats: ['A1', 'A2'] }));
    const mine = check('GET /api/showtimes/:id/seats', await api().get(`/api/showtimes/${sid}/seats`).set(user.auth));
    assert.equal(mine.seatLayout.A['1'].lockedByYou, true);
    assert.ok(mine.lockExpiresAt);
    check('POST /api/showtimes/:id/release-seats', await api().post(`/api/showtimes/${sid}/release-seats`).set(user.auth).send({ seats: ['A2'] }));
    check('POST /api/bookings/quote', await api().post('/api/bookings/quote').set(user.auth).send({ showtimeId: sid, seats: ['A1'], promoCode: 'SAVE10' }));

    // A pending booking that is abandoned, one made through the older POST /api/bookings, and two that are paid.
    const pending = check('POST /api/bookings/pending', await api().post('/api/bookings/pending').set(user.auth).send({ showtimeId: sid, seats: ['A1'], customerDetails: customer }), { status: 201 });
    check('PUT /api/bookings/:id/cancel-pending', await api().put(`/api/bookings/${pending.bookingId}/cancel-pending`).set(user.auth));
    await api().post(`/api/showtimes/${sid}/lock-seats`).set(user.auth).send({ seats: ['B1'] });
    check('POST /api/bookings', await api().post('/api/bookings').set(user.auth).send({ showtimeId: sid, seats: ['B1'], customerDetails: customer }), { status: 201 });

    const lockC = await api().post(`/api/showtimes/${sid}/lock-seats`).set(user.auth).send({ seats: ['C1', 'C2'] });
    assert.equal(lockC.status, 200);
    const paidPending = check('POST /api/bookings/pending', await api().post('/api/bookings/pending').set(user.auth).send({ showtimeId: sid, seats: ['C1', 'C2'], customerDetails: customer, promoCode: 'SAVE10' }), { status: 201 });
    const checkout = check('POST /api/payments/checkout-session', await api().post('/api/payments/checkout-session').set(user.auth).send({ bookingId: paidPending.bookingId }));
    const { res: webhook } = await payAndNotify(api, fake, checkout.sessionId);
    check('POST /api/payments/stripe/webhook', webhook);
    check('POST /api/showtimes/:id/reserve-seats', await api().post(`/api/showtimes/${sid}/reserve-seats`).set(user.auth).send({ seats: ['C1', 'C2'] }));

    const second = await startCheckout(api, user, sid, ['D1']);
    await payAndNotify(api, fake, second.checkout.sessionId);

    const booking = check('GET /api/bookings/:id', await api().get(`/api/bookings/${paidPending.bookingId}`).set(user.auth));
    assert.equal(booking.status, 'confirmed');
    assert.ok(booking.payment && booking.payment.paymentIntentId, 'the owner sees the payment');
    check('GET /api/bookings/confirmation/:code', await api().get(`/api/bookings/confirmation/${booking.confirmationCode}`).set(user.auth));
    const masked = check('GET /api/bookings/confirmation/:code', await api().get(`/api/bookings/confirmation/${booking.confirmationCode}`));
    assert.equal(masked.payment, undefined, 'strangers do not see payment details');
    check('PUT /api/bookings/:id/cancel', await api().put(`/api/bookings/${second.booking.bookingId}/cancel`).set(user.auth));
    check('GET /api/bookings', await api().get('/api/bookings').set(user.auth));

    // ---- a guest (guest checkout is off by default)
    check('PUT /api/settings/features', await api().put('/api/settings/features').set(admin.auth).send({ featureToggles: { guestCheckout: true } }));
    const guestLock = check('POST /api/showtimes/:id/lock-seats', await api().post(`/api/showtimes/${sid}/lock-seats`).send({ seats: ['E1'] }));
    assert.ok(guestLock.holdToken, 'guests get a hold token');
    const guest = check('POST /api/bookings/guest', await api().post('/api/bookings/guest').send({ showtimeId: sid, seats: ['E1'], customerDetails: customer, holdToken: guestLock.holdToken }), { status: 201 });
    assert.ok(guest.guestToken);

    // ---- password reset (the emailed token is replaced by a known one)
    check('POST /api/password/forgot', await api().post('/api/password/forgot').send({ email: user.email }));
    const token = 'a'.repeat(64);
    await User.updateOne({ email: user.email }, { $set: { resetPasswordTokenHash: sha256(token), resetPasswordExpires: new Date(Date.now() + 600000) } });
    assert.equal(check('GET /api/password/validate/:token', await api().get(`/api/password/validate/${token}`)).valid, true);
    check('POST /api/password/reset', await api().post('/api/password/reset').send({ token, password: 'newsecret123' }));
    const relogin = await api().post('/api/users/login').send({ email: user.email, password: 'newsecret123' });
    const carol = { auth: { Cookie: relogin.headers['set-cookie'].map((c) => c.split(';')[0]).join('; '), 'X-CSRF-Token': relogin.body.csrfToken } };
    check('PUT /api/users/profile/password', await api().put('/api/users/profile/password').set(carol.auth).send({ currentPassword: 'newsecret123', newPassword: 'another123' }));
    check('POST /api/users/logout', await api().post('/api/users/logout').set(user.auth));

    // ---- admin: catalog
    const newMovie = check('POST /api/movies', await api().post('/api/movies').set(admin.auth).send({
      title: 'Contract Movie', description: 'd', posterUrl: 'https://example.com/p.jpg', duration: '1h 50m', genre: 'Drama, Comedy',
      releaseDate: '2025-01-01', status: 'active', price: '₹250',
    }), { status: 201 });
    check('PUT /api/movies/:id', await api().put(`/api/movies/${newMovie._id}`).set(admin.auth).send({ rating: 7.5 }));
    const newTheater = check('POST /api/theaters', await api().post('/api/theaters').set(admin.auth).send({ name: 'Contract Hall', location: 'Goa', screens: 2, totalSeats: 200, status: 'active' }), { status: 201 });
    check('PUT /api/theaters/:id', await api().put(`/api/theaters/${newTheater._id}`).set(admin.auth).send({ openHours: { weekday: '9-11', weekend: '9-12' } }));
    const date = addDays(localDateString(), 5);
    const newShow = check('POST /api/showtimes', await api().post('/api/showtimes').set(admin.auth).send({
      movieId: newMovie._id, theaterId: newTheater._id, screen: '1', date, time: '6:00 PM', price: 300, totalSeats: 60,
    }), { status: 201 });
    check('PUT /api/showtimes/:id', await api().put(`/api/showtimes/${newShow._id}`).set(admin.auth).send({ price: 320 }));
    const cancelled = check('PUT /api/showtimes/:id', await api().put(`/api/showtimes/${newShow._id}`).set(admin.auth).send({ status: 'cancelled' }));
    assert.equal(cancelled.cancelledBookings, 0);
    const doomed = check('POST /api/showtimes', await api().post('/api/showtimes').set(admin.auth).send({
      movieId: newMovie._id, theaterId: newTheater._id, screen: '2', date, time: '9:00 PM', price: 300, totalSeats: 60,
    }), { status: 201 });
    check('DELETE /api/showtimes/:id', await api().delete(`/api/showtimes/${doomed._id}`).set(admin.auth));
    await api().delete(`/api/showtimes/${newShow._id}`).set(admin.auth);
    check('DELETE /api/movies/:id', await api().delete(`/api/movies/${newMovie._id}`).set(admin.auth));
    check('DELETE /api/theaters/:id', await api().delete(`/api/theaters/${newTheater._id}`).set(admin.auth));

    // ---- admin: dashboards. The paid show is moved to today so the date-bounded reports include it.
    await Showtime.updateOne({ _id: sid }, { $set: { date: localDateString() } });
    const range = { startDate: addDays(localDateString(), -7), endDate: addDays(localDateString(), 7) };
    for (const name of ['stats', 'revenue', 'genres', 'theater-occupancy', 'top-movies', 'monthly-revenue', 'demographics', 'weekly-trends', 'historical-revenue']) {
      check(`GET /api/admin/dashboard/${name}`, await api().get(`/api/admin/dashboard/${name}`).set(admin.auth));
    }
    for (const name of ['daily-ticket-sales', 'movie-revenue', 'showtime-revenue']) {
      check(`GET /api/admin/dashboard/${name}`, await api().get(`/api/admin/dashboard/${name}`).query(range).set(admin.auth));
    }

    // ---- admin: catalog sync. TMDB is not called from tests: its import is replaced by a canned result.
    check('GET /api/admin/catalog/status', await api().get('/api/admin/catalog/status').set(admin.auth));
    const saved = { isConfigured: tmdb.isConfigured, importMovies: tmdb.importMovies, days: config.autoScheduleDays };
    try {
      config.autoScheduleDays = 2;
      tmdb.isConfigured = () => true;
      tmdb.importMovies = async () => ({ created: 0, updated: 0, skipped: 0, nowPlaying: 0, upcoming: 0 });
      check('POST /api/admin/catalog/import-tmdb', await api().post('/api/admin/catalog/import-tmdb').set(admin.auth));
      check('POST /api/admin/catalog/rebuild-schedule', await api().post('/api/admin/catalog/rebuild-schedule').set(admin.auth));
    } finally {
      tmdb.isConfigured = saved.isConfigured;
      tmdb.importMovies = saved.importMovies;
      config.autoScheduleDays = saved.days;
    }

    // ---- admin: settings
    check('GET /api/settings', await api().get('/api/settings').set(admin.auth));
    check('PUT /api/settings/general', await api().put('/api/settings/general').set(admin.auth).send({ siteName: 'FilmFlex', siteDescription: 'x', contactEmail: '', supportPhone: '' }));
    check('PUT /api/settings/notifications', await api().put('/api/settings/notifications').set(admin.auth).send({ notificationSettings: { reminders: false } }));
    check('PUT /api/settings/payment', await api().put('/api/settings/payment').set(admin.auth).send({ paymentSettings: { currency: 'INR' } }));
    check('POST /api/settings/reset', await api().post('/api/settings/reset').set(admin.auth));
    check('POST /api/users/admin/login', await api().post('/api/users/admin/login').send({ email: admin.email, password: 'adminpass123' }));
  });

  it('error responses share one shape', async () => {
    checkError(await api().get('/api/movies/0123456789abcdef01234567'), 404);
    checkError(await api().post('/api/users').send({ name: 'x', email: 'nope', password: '1' }), 400);
    checkError(await api().get('/api/users/profile'), 401);
    const v = await api().post('/api/users').send({ name: 'x', email: 'nope', password: '1' });
    assert.ok(v.body.errors.length > 0, 'validation errors list the fields');
    // A seat someone else holds: 409 naming the seats.
    const { showtime } = await createShowtime();
    const first = await registerUser(api, { name: 'First' });
    const second = await registerUser(api, { name: 'Second' });
    await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(first.auth).send({ seats: ['A1'] });
    const taken = await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(second.auth).send({ seats: ['A1', 'A2'] });
    checkError(taken, 409);
    assert.deepEqual(taken.body.unavailableSeats, ['A1']);
  });

  it('the contract table lists every route, and every route was checked', () => {
    const routes = declaredRoutes();
    assert.ok(routes.length > 50, `found only ${routes.length} routes; did the route file layout change?`);
    const tableKeys = Object.keys(endpoints);
    assert.deepEqual(routes.filter((r) => !endpoints[r]), [], 'routes without a contract');
    assert.deepEqual(tableKeys.filter((k) => !routes.includes(k)), [], 'contracts for routes that do not exist');
    assert.deepEqual(tableKeys.filter((k) => !covered.has(k)), [], 'contracts this test never checked');
  });
});
