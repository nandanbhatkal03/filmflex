const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, registerUser, createAdmin, createShowtime } = require('./helpers');

const ADMIN_GETS = [
  '/api/admin/dashboard/stats',
  '/api/admin/dashboard/revenue',
  '/api/admin/dashboard/genres',
  '/api/admin/dashboard/theater-occupancy',
  '/api/admin/dashboard/top-movies',
  '/api/admin/dashboard/monthly-revenue',
  '/api/admin/dashboard/demographics',
  '/api/admin/dashboard/weekly-trends',
  '/api/admin/dashboard/daily-ticket-sales',
  '/api/admin/dashboard/movie-revenue',
  '/api/admin/dashboard/showtime-revenue',
  '/api/admin/dashboard/historical-revenue',
  '/api/settings',
];

describe('admin access control', () => {
  let srv;
  let api;
  let user;
  let admin;
  let fixtures;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    user = await registerUser(api);
    admin = await createAdmin(api);
    fixtures = await createShowtime();
  });
  after(() => srv.stop());

  it('returns 401 without a token and 403 for a normal user on every admin GET', async () => {
    for (const path of ADMIN_GETS) {
      assert.equal((await api().get(path)).status, 401, `${path} without token`);
      assert.equal((await api().get(path).set(user.auth)).status, 403, `${path} as user`);
    }
  });

  it('returns 403 for a normal user on every admin write', async () => {
    const { movie, theater, showtime } = fixtures;
    const writes = [
      ['post', '/api/movies', {}],
      ['put', `/api/movies/${movie._id}`, { title: 'Hacked' }],
      ['delete', `/api/movies/${movie._id}`],
      ['post', '/api/theaters', {}],
      ['put', `/api/theaters/${theater._id}`, { name: 'Hacked' }],
      ['delete', `/api/theaters/${theater._id}`],
      ['post', '/api/showtimes', {}],
      ['put', `/api/showtimes/${showtime._id}`, { price: 1 }],
      ['delete', `/api/showtimes/${showtime._id}`],
      ['put', '/api/settings/general', {}],
      ['put', '/api/settings/features', {}],
      ['put', '/api/settings/notifications', {}],
      ['put', '/api/settings/payment', {}],
      ['post', '/api/settings/reset'],
    ];
    for (const [method, path, body] of writes) {
      const res = await api()[method](path).set(user.auth).send(body);
      assert.equal(res.status, 403, `${method.toUpperCase()} ${path}`);
    }
    // Nothing changed
    const m = await api().get(`/api/movies/${movie._id}`);
    assert.equal(m.body.title, movie.title);
  });

  it('allows the admin on every admin GET with the documented shapes', async () => {
    for (const path of ADMIN_GETS) {
      const res = await api().get(path).set(admin.auth);
      assert.equal(res.status, 200, path);
    }
    const stats = await api().get('/api/admin/dashboard/stats').set(admin.auth);
    assert.deepEqual(stats.body.stats.map((s) => s.title), ['Total Bookings', 'Revenue', 'Active Movies', 'Users']);
    const monthly = await api().get('/api/admin/dashboard/monthly-revenue').set(admin.auth);
    assert.equal(monthly.body.length, 12);
    const weekly = await api().get('/api/admin/dashboard/weekly-trends').set(admin.auth);
    assert.deepEqual(weekly.body.map((d) => d.day), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });

  it('a user whose role is changed to user in the DB loses admin access immediately', async () => {
    const User = require('../src/models/User');
    const a2 = await createAdmin(api);
    await User.updateOne({ _id: a2._id }, { role: 'user' });
    assert.equal((await api().get('/api/settings').set(a2.auth)).status, 403);
  });

  it('settings: updates, keeps the fixed 5% fee, rejects non-INR, and resets', async () => {
    const s = await api().get('/api/settings').set(admin.auth);
    assert.equal(s.body.paymentSettings.convenienceFeePercent, 5);
    const feat = await api().put('/api/settings/features').set(admin.auth).send({ featureToggles: { guestCheckout: true } });
    assert.equal(feat.body.featureToggles.guestCheckout, true);
    assert.equal(feat.body.featureToggles.onlineBooking, true, 'other toggles untouched');
    const usd = await api().put('/api/settings/payment').set(admin.auth).send({ paymentSettings: { currency: 'USD' } });
    assert.equal(usd.status, 400);
    const reset = await api().post('/api/settings/reset').set(admin.auth);
    assert.equal(reset.body.featureToggles.guestCheckout, false);
  });
});
