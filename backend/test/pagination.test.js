const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { startTestServer, registerUser, createAdmin, createShowtime } = require('./helpers');
const Movie = require('../src/models/Movie');
const { localDateString } = require('../src/utils/time');

const pageMeta = (res) => ({
  total: Number(res.headers['x-total-count']),
  page: Number(res.headers['x-page']),
  perPage: Number(res.headers['x-per-page']),
  totalPages: Number(res.headers['x-total-pages']),
  link: res.headers.link || '',
});

describe('pagination, health and list bounds', () => {
  let srv;
  let api;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
  });
  after(() => srv.stop());

  it('pages through movies with metadata headers, never repeating or skipping one', async () => {
    const titles = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf'];
    await Movie.insertMany(titles.map((title) => ({
      title, description: 'x', posterUrl: 'https://example.com/p.jpg', duration: '2h 0m', durationMinutes: 120,
      genre: ['Drama'], releaseDate: new Date('2024-01-01'), status: 'active', price: '₹200',
    })));
    const seen = [];
    for (let page = 1; page <= 3; page++) {
      const res = await api().get(`/api/movies?sort=title&limit=3&page=${page}`).expect(200);
      assert.ok(Array.isArray(res.body), 'the body stays a plain array');
      const meta = pageMeta(res);
      assert.deepEqual({ total: meta.total, page: meta.page, perPage: meta.perPage, totalPages: meta.totalPages }, { total: 7, page, perPage: 3, totalPages: 3 });
      seen.push(...res.body.map((m) => m.title));
      if (page === 1) {
        assert.match(meta.link, /\/api\/movies\?[^>]*\bpage=2\b[^>]*>; rel="next"/);
        assert.doesNotMatch(meta.link, /rel="prev"/);
      }
      if (page === 3) {
        assert.match(meta.link, /\/api\/movies\?[^>]*\bpage=2\b[^>]*>; rel="prev"/);
        assert.doesNotMatch(meta.link, /rel="next"/);
        assert.match(meta.link, /sort=title/, 'links keep the other query parameters');
      }
    }
    assert.deepEqual(seen, titles);
  });

  it('clamps an oversized limit and rejects invalid page parameters', async () => {
    const big = await api().get('/api/movies?limit=100000').expect(200);
    assert.equal(pageMeta(big).perPage, 100);
    const bigShows = await api().get('/api/showtimes?all=true&limit=100000').expect(200);
    assert.equal(pageMeta(bigShows).perPage, 500);
    assert.equal((await api().get('/api/movies?page=0')).status, 400);
    assert.equal((await api().get('/api/movies?limit=abc')).status, 400);
    assert.equal((await api().get('/api/theaters?limit=-1')).status, 400);
  });

  it('lets admins search and page all showtimes on the server', async () => {
    const admin = await createAdmin(api);
    const a = await createShowtime({ daysAhead: 2 });
    const b = await createShowtime({ daysAhead: 3 });
    await createShowtime({ daysAhead: 4 });

    const byMovie = await api().get('/api/showtimes').query({ all: 'true', search: a.movie.title }).set(admin.auth).expect(200);
    assert.deepEqual(byMovie.body.map((s) => String(s._id)), [String(a.showtime._id)]);
    assert.equal(pageMeta(byMovie).total, 1);

    const byTheater = await api().get('/api/showtimes').query({ all: 'true', search: b.theater.name.toUpperCase() }).set(admin.auth).expect(200);
    assert.deepEqual(byTheater.body.map((s) => String(s._id)), [String(b.showtime._id)], 'theater name, case-insensitive');

    const regexChars = await api().get('/api/showtimes').query({ all: 'true', search: '.*' }).set(admin.auth).expect(200);
    assert.equal(regexChars.body.length, 0, 'search text is matched literally, not as a regex');

    const p1 = await api().get('/api/showtimes?all=true&limit=2&page=1').set(admin.auth).expect(200);
    const p2 = await api().get('/api/showtimes?all=true&limit=2&page=2').set(admin.auth).expect(200);
    assert.equal(pageMeta(p1).total, 3);
    assert.equal(p1.body.length, 2);
    assert.equal(p2.body.length, 1);
    const ids = new Set([...p1.body, ...p2.body].map((s) => String(s._id)));
    assert.equal(ids.size, 3);
    const starts = [...p1.body, ...p2.body].map((s) => new Date(s.startsAt).getTime());
    assert.deepEqual(starts, [...starts].sort((x, y) => x - y), 'ordered by start time across pages');
  });

  it('bounds grouped showtimes to one day (today when no date is given)', async () => {
    const { showtime } = await createShowtime({ daysAhead: 5 });
    const noDate = await api().get('/api/showtimes?grouped=true').expect(200);
    const ids = noDate.body.flatMap((g) => g.movies.flatMap((m) => m.times.map((s) => String(s.id))));
    assert.ok(!ids.includes(String(showtime._id)), 'a show in 5 days is not in today\'s grouped list');
    const withDate = await api().get(`/api/showtimes?grouped=true&date=${showtime.date}`).expect(200);
    const ids2 = withDate.body.flatMap((g) => g.movies.flatMap((m) => m.times.map((s) => String(s.id))));
    assert.ok(ids2.includes(String(showtime._id)));
    assert.notEqual(showtime.date, localDateString());
  });

  it('pages my bookings', async () => {
    const u = await registerUser(api);
    const res = await api().get('/api/bookings?limit=10').set(u.auth).expect(200);
    assert.deepEqual(res.body, []);
    assert.deepEqual({ total: pageMeta(res).total, totalPages: pageMeta(res).totalPages, perPage: pageMeta(res).perPage }, { total: 0, totalPages: 1, perPage: 10 });
    assert.equal((await api().get('/api/bookings?limit=1000').set(u.auth)).headers['x-per-page'], '100');
  });

  it('exposes the pagination headers to the browser through CORS', async () => {
    const res = await api().get('/api/movies').set('Origin', 'http://localhost:8080').expect(200);
    const exposed = (res.headers['access-control-expose-headers'] || '').split(',').map((h) => h.trim().toLowerCase());
    for (const h of ['x-total-count', 'x-page', 'x-per-page', 'x-total-pages', 'link']) assert.ok(exposed.includes(h), h);
  });

  it('health answers 200 with the database up and 503 when it is down', async () => {
    const up = await api().get('/api/health');
    assert.equal(up.status, 200);
    assert.equal(up.body.db, 'connected');
    // Simulate a lost connection without tearing down the shared test database.
    Object.defineProperty(mongoose.connection, 'readyState', { get: () => 0, configurable: true });
    try {
      const down = await api().get('/api/health');
      assert.equal(down.status, 503);
      assert.equal(down.body.status, 'unavailable');
      assert.equal(down.body.db, 'disconnected');
    } finally {
      delete mongoose.connection.readyState;
    }
    assert.equal((await api().get('/api/health')).status, 200);
  });
});
