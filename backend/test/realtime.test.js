const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { io: connect } = require('socket.io-client');
const { startTestServer, createAdmin, registerUser, createShowtime, startCheckout, payAndNotify } = require('./helpers');
const socketService = require('../src/services/socketService');
const tmdb = require('../src/services/tmdbService');
const Movie = require('../src/models/Movie');

/** Resolves with the next `event` payload on `socket` that passes `match`, or rejects after `ms`. */
function next(socket, event, match = () => true, ms = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`no ${event} within ${ms}ms`));
    }, ms);
    function handler(payload) {
      if (!match(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

/** Resolves true if `event` arrives within `ms`, false otherwise. */
const arrives = (socket, event, ms = 700) => next(socket, event, () => true, ms).then(() => true, () => false);

describe('real-time events', () => {
  let srv;
  let api;
  let server;
  let url;
  let admin;
  const sockets = [];
  // Browsers send the session cookies with the WebSocket handshake; Node needs them as a header.
  const open = (cookie) =>
    new Promise((resolve, reject) => {
      const opts = { transports: ['websocket'], reconnection: false };
      if (cookie) opts.extraHeaders = { Cookie: cookie };
      const s = connect(url, opts);
      sockets.push(s);
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });

  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    server = http.createServer(srv.app);
    socketService.init(server, ['http://localhost']);
    await new Promise((r) => server.listen(0, r));
    url = `http://localhost:${server.address().port}`;
    admin = await createAdmin(api);
  });
  after(async () => {
    sockets.forEach((s) => s.close());
    socketService.close();
    await new Promise((r) => server.close(r));
    await srv.stop();
  });

  it('broadcasts catalog changes to everyone', async () => {
    const guest = await open();
    const created = next(guest, 'catalog_changed', (p) => p.entity === 'movie' && p.action === 'created');
    const res = await api().post('/api/movies').set(admin.auth).send({
      title: 'Live Film', genre: 'Drama', duration: 100, releaseDate: '2026-01-01', posterUrl: 'https://example.com/p.jpg',
      description: 'x', status: 'active', price: 200,
    }).expect(201);
    assert.equal((await created).id, res.body._id);

    // Reading a movie is not a change; editing one is.
    const noise = arrives(guest, 'catalog_changed');
    await api().get(`/api/movies/${res.body._id}`).expect(200);
    assert.equal(await noise, false, 'a GET must not broadcast catalog_changed');
    const updated = next(guest, 'catalog_changed', (p) => p.entity === 'movie' && p.action === 'updated');
    await api().put(`/api/movies/${res.body._id}`).set(admin.auth).send({ title: 'Live Film 2' }).expect(200);
    assert.equal((await updated).id, res.body._id);

    const theaterEvent = next(guest, 'catalog_changed', (p) => p.entity === 'theater');
    await api().post('/api/theaters').set(admin.auth).send({ name: 'Live T', location: 'Karwar', screens: 2, totalSeats: 200, status: 'active' }).expect(201);
    assert.equal((await theaterEvent).action, 'created');
  });

  it('sends new seat counts to everyone and booking news only to admins', async () => {
    const user = await registerUser(api);
    const guest = await open();
    // A customer's token does not open the admin room, not even in the admin cookie.
    const customerWithToken = await open(`ff_user=${user.token}; ff_admin=${user.token}`);
    const adminSocket = await open(`ff_admin=${admin.token}`);
    const { showtime } = await createShowtime({ totalSeats: 50 });
    const id = String(showtime._id);

    const counts = next(guest, 'showtime_availability', (p) => p.showtimeId === id);
    const adminNews = next(adminSocket, 'admin_stats_changed', (p) => p.showtimeId === id);
    const leaked = arrives(customerWithToken, 'admin_stats_changed');
    const { checkout } = await startCheckout(api, user, id, ['A1', 'A2']);
    await payAndNotify(api, srv.stripe, checkout.sessionId);

    assert.deepEqual(await counts, { showtimeId: id, availableSeats: 48, totalSeats: 50 });
    assert.equal((await adminNews).reason, 'booking_confirmed');
    assert.equal(await leaked, false, 'non-admins never receive admin events');
  });

  it('a bad token still connects, without the admin room', async () => {
    const s = await open('ff_admin=not-a-jwt');
    assert.ok(s.connected);
  });
});

describe('TMDB import', () => {
  let srv;
  let api;
  let admin;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    admin = await createAdmin(api);
  });
  after(() => srv.stop());

  const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const details = {
    101: {
      id: 101, title: 'Now Film', overview: 'Playing now.', poster_path: '/now.jpg', backdrop_path: '/now-b.jpg', release_date: '2026-12-01',
      runtime: 132, vote_average: 7.46, genres: [{ name: 'Action' }, { name: 'Drama' }],
      credits: { crew: [{ job: 'Writer', name: 'W' }, { job: 'Director', name: 'Dee Rector' }], cast: [{ name: 'One' }, { name: 'Two' }] },
      videos: { results: [{ site: 'YouTube', type: 'Teaser', key: 'tease' }, { site: 'YouTube', type: 'Trailer', official: true, key: 'trail' }] },
    },
    102: { id: 102, title: 'Soon Film', overview: 'Coming soon.', poster_path: '/soon.jpg', release_date: future, runtime: 0, vote_average: 0, genres: [] },
    103: { id: 103, title: 'No Poster', overview: 'x', poster_path: null, release_date: '2026-11-01', runtime: 90 },
    104: { id: 104, title: 'Interstellar', overview: 'Space.', poster_path: '/i.jpg', release_date: '2014-11-07', runtime: 169, vote_average: 8.7 },
  };
  const calls = [];
  const fakeFetch = (status = 200) => async (url, { headers }) => {
    calls.push({ url, headers });
    const u = new URL(url);
    const json = (body) => ({ ok: status === 200, status, json: async () => body });
    if (u.pathname.endsWith('/now_playing')) return json({ results: [{ id: 101, popularity: 50 }, { id: 103 }, { id: 104, popularity: 10 }], total_pages: 1 });
    if (u.pathname.endsWith('/upcoming')) return json({ results: [{ id: 102 }, { id: 101 }], total_pages: 1 });
    return json(details[u.pathname.split('/').pop()]);
  };

  it('imports now-playing and upcoming movies with their details', async () => {
    // A seeded copy of one of them already exists: it is adopted, not duplicated.
    await Movie.create({ title: 'Interstellar', description: 'old', posterUrl: 'x', duration: '2h 49m', durationMinutes: 169, releaseDate: new Date('2014-11-07'), status: 'active', price: '₹350' });
    const r = await tmdb.importMovies({ apiKey: 'a'.repeat(32), region: 'IN', fetchImpl: fakeFetch() });
    assert.deepEqual(r, { created: 2, updated: 1, skipped: 1, nowPlaying: 3, upcoming: 2 });

    const now = await Movie.findOne({ tmdbId: 101 });
    assert.equal(now.status, 'active');
    assert.equal(now.posterUrl, 'https://image.tmdb.org/t/p/w500/now.jpg');
    assert.equal(now.backdropUrl, 'https://image.tmdb.org/t/p/w1280/now-b.jpg');
    assert.equal(now.duration, '2h 12m');
    assert.equal(now.director, 'Dee Rector');
    assert.equal(now.rating, 7.5);
    assert.equal(now.trailer, 'https://www.youtube.com/embed/trail');
    assert.deepEqual(now.genre, ['Action', 'Drama']);
    assert.equal(now.isFeatured, true);

    const soon = await Movie.findOne({ tmdbId: 102 });
    assert.equal(soon.status, 'upcoming');
    assert.equal(soon.durationMinutes, 120, 'missing runtime falls back to 2 hours');

    const adopted = await Movie.find({ title: 'Interstellar' });
    assert.equal(adopted.length, 1);
    assert.equal(adopted[0].tmdbId, 104);
    assert.equal(adopted[0].price, '₹350', 'the price is kept');
    assert.ok(calls.every((c) => new URL(c.url).searchParams.get('api_key') === 'a'.repeat(32)), 'v3 keys go in the query string');
  });

  it('re-importing keeps admin choices', async () => {
    await Movie.updateOne({ tmdbId: 101 }, { $set: { status: 'archived', price: '₹999', isFeatured: false } });
    calls.length = 0;
    await tmdb.importMovies({ apiKey: 'header.payload.signature', region: 'IN', fetchImpl: fakeFetch() });
    const m = await Movie.findOne({ tmdbId: 101 });
    assert.equal(m.status, 'archived');
    assert.equal(m.price, '₹999');
    assert.equal(m.isFeatured, false);
    assert.equal(await Movie.countDocuments({ tmdbId: 101 }), 1);
    assert.ok(calls.every((c) => c.headers.Authorization === 'Bearer header.payload.signature'), 'v4 tokens go in a header');
  });

  it('reports a rejected key clearly; the admin endpoint says when no key is set', async () => {
    await assert.rejects(tmdb.importMovies({ apiKey: 'bad', fetchImpl: fakeFetch(401) }), /rejected TMDB_API_KEY/);
    const res = await api().post('/api/admin/catalog/import-tmdb').set(admin.auth).expect(503);
    assert.match(res.body.message, /TMDB_API_KEY/);
    const user = await registerUser(api);
    await api().post('/api/admin/catalog/import-tmdb').set(user.auth).expect(403);
  });
});
