const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, createAdmin, registerUser, startCheckout, payAndNotify } = require('./helpers');
const schedule = require('../src/services/scheduleService');
const Movie = require('../src/models/Movie');
const Theater = require('../src/models/Theater');
const Showtime = require('../src/models/Showtime');
const { localDateString, addDays, toInstant } = require('../src/utils/time');

const movieDoc = (title, extra = {}) => ({
  title,
  description: 'x',
  posterUrl: 'https://example.com/p.jpg',
  duration: '2h 0m',
  durationMinutes: 120,
  genre: ['Drama'],
  releaseDate: new Date('2024-01-01'),
  status: 'active',
  ...extra,
});

describe('automatic schedule', () => {
  let srv;
  let api;
  let admin;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
  });
  after(() => srv.stop());
  beforeEach(async () => {
    await srv.reset();
    srv.stripe.sessions.clear();
    admin = await createAdmin(api);
  });

  it('prices matinee, evening and weekend shows from the theater base price', () => {
    const wed = '2026-12-23';
    const sat = '2026-12-26';
    assert.equal(schedule.priceFor(250, wed, 10 * 60), 200); // 20% off before noon
    assert.equal(schedule.priceFor(250, wed, 14 * 60), 250);
    assert.equal(schedule.priceFor(250, wed, 19 * 60), 300); // 20% on from 5 PM
    assert.equal(schedule.priceFor(250, sat, 19 * 60), 350); // + ₹50 at weekends
  });

  it('fits shows of a movie into the day with a gap, none after 10:45 PM', () => {
    const slots = schedule.slotsFor(169, 1); // 2h 49m + 20 min gap -> every 3h 15m from 9:00
    assert.deepEqual(slots, [540, 735, 930, 1125, 1320]);
    assert.ok(schedule.slotsFor(90, 2).every((t) => t <= 22 * 60 + 45));
  });

  it('fills every screen of every active theater for the coming days, once', async () => {
    await Movie.create([movieDoc('A'), movieDoc('B'), movieDoc('Gone', { status: 'archived' })]);
    const open = await Theater.create({ name: 'Open', location: 'Karwar', screens: 2, totalSeats: 300, basePrice: 200 });
    await Theater.create({ name: 'Shut', location: 'Karwar', screens: 3, totalSeats: 300, status: 'maintenance' });

    const now = new Date();
    const created = await schedule.fillSchedule({ days: 3, now });
    assert.ok(created > 0);
    const shows = await Showtime.find().populate('movieId', 'title');
    assert.equal(shows.length, created);
    assert.ok(shows.every((s) => String(s.theaterId) === String(open._id)), 'theaters under maintenance get no shows');
    assert.ok(shows.every((s) => s.startsAt > now), 'nothing in the past');
    assert.ok(shows.every((s) => s.movieId.title !== 'Gone'), 'archived movies are not scheduled');
    assert.ok(shows.every((s) => s.autoScheduled && s.totalSeats === 150 && s.endsAt - s.startsAt === 120 * 60000));
    const tomorrow = addDays(localDateString(now), 1);
    for (const screen of ['1', '2']) {
      assert.ok(shows.some((s) => s.date === tomorrow && s.screen === screen), `screen ${screen} has shows tomorrow`);
    }
    assert.equal(await schedule.fillSchedule({ days: 3, now }), 0, 'running again adds nothing');
  });

  it('leaves a screen-day an admin scheduled alone', async () => {
    const [movie] = await Movie.create([movieDoc('A')]);
    const theater = await Theater.create({ name: 'T', location: 'Karwar', screens: 1, totalSeats: 100 });
    const date = addDays(localDateString(), 1);
    await api().post('/api/showtimes').set(admin.auth).send({
      movieId: String(movie._id), theaterId: String(theater._id), screen: '1', date, time: '8:00 PM', price: 999, totalSeats: 60,
    }).expect(201);
    await schedule.fillSchedule({ days: 2 });
    const thatDay = await Showtime.find({ date });
    assert.equal(thatDay.length, 1);
    assert.equal(thatDay[0].price, 999);
  });

  it('rebuild gives new movies shows but keeps screen-days with bookings', async () => {
    await Movie.create([movieDoc('Old')]);
    await Theater.create({ name: 'T', location: 'Karwar', screens: 2, totalSeats: 100 });
    await schedule.fillSchedule({ days: 2 });
    const target = await Showtime.findOne({ date: addDays(localDateString(), 1), screen: '1' }).sort({ startsAt: 1 });

    const user = await registerUser(api);
    const { checkout } = await startCheckout(api, user, String(target._id), ['A1']);
    await payAndNotify(api, srv.stripe, checkout.sessionId);
    const keptDay = await Showtime.find({ date: target.date, screen: '1' }).select('_id');

    await Movie.create([movieDoc('New', { rating: 9 })]); // best rated, so it is picked first
    const { removed, created } = await schedule.rebuildSchedule({ days: 2 });
    assert.ok(removed > 0 && created > 0);
    const stillThere = await Showtime.find({ date: target.date, screen: '1' }).select('_id');
    assert.deepEqual(stillThere.map(String).sort(), keptDay.map(String).sort(), 'the booked screen-day is untouched');
    const booked = await Showtime.findById(target._id);
    assert.equal(booked.bookedCount, 1);
    const newMovie = await Movie.findOne({ title: 'New' });
    assert.ok(await Showtime.exists({ movieId: newMovie._id }), 'the new movie now has shows');
  });

  it('moves shows to ongoing and completed, and releases upcoming movies', async () => {
    const [movie] = await Movie.create([movieDoc('A'), movieDoc('Soon', { status: 'upcoming', releaseDate: new Date(Date.now() - 1000) })]);
    const theater = await Theater.create({ name: 'T', location: 'Karwar', screens: 2, totalSeats: 100 });
    const base = { movieId: movie._id, theaterId: theater._id, date: localDateString(), time: '1:00 PM', price: 100, totalSeats: 50, seatsPerRow: 10 };
    const running = await Showtime.create({ ...base, screen: '1', startsAt: new Date(Date.now() - 30 * 60000) });
    const done = await Showtime.create({ ...base, screen: '2', startsAt: new Date(Date.now() - 3 * 3600000) });

    const first = await schedule.updateStatuses();
    assert.equal(first.started, 2);
    assert.equal((await Showtime.findById(running._id)).status, 'ongoing');
    assert.ok((await Showtime.findById(running._id)).endsAt, 'endsAt is filled in for older records');
    assert.equal((await Showtime.findById(done._id)).status, 'completed', '2h movie that began 3h ago is over');
    assert.equal(first.released, 1);
    assert.equal((await Movie.findOne({ title: 'Soon' })).status, 'active');
  });

  it('public listings hide shows that have started; the admin list keeps them', async () => {
    const [movie] = await Movie.create([movieDoc('A')]);
    const theater = await Theater.create({ name: 'T', location: 'Karwar', screens: 2, totalSeats: 100 });
    const today = localDateString();
    const base = { movieId: movie._id, theaterId: theater._id, date: today, price: 100, totalSeats: 50, seatsPerRow: 10 };
    const started = await Showtime.create({ ...base, screen: '1', time: '12:00 AM', startsAt: new Date(Date.now() - 60000) });
    const later = await Showtime.create({ ...base, screen: '2', time: '11:59 PM', startsAt: new Date(Date.now() + 3600000) });

    const pub = await api().get('/api/showtimes').query({ date: today }).expect(200);
    assert.deepEqual(pub.body.map((s) => s._id), [String(later._id)]);
    const theaterDay = await api().get(`/api/theaters/${theater._id}/showtimes`).query({ date: today }).expect(200);
    assert.equal(theaterDay.body[0].times.length, 1);
    const all = await api().get('/api/showtimes').query({ all: 'true' }).set(admin.auth).expect(200);
    assert.ok(all.body.some((s) => s._id === String(started._id)));
  });

  it('admin rebuild endpoint reports that the schedule is off in tests, and admin-made shows get endsAt', async () => {
    await api().post('/api/admin/catalog/rebuild-schedule').set(admin.auth).expect(400);
    const status = await api().get('/api/admin/catalog/status').set(admin.auth).expect(200);
    assert.equal(status.body.autoScheduleDays, 0);
    const [movie] = await Movie.create([movieDoc('A', { durationMinutes: 150 })]);
    const theater = await Theater.create({ name: 'T', location: 'Karwar', screens: 1, totalSeats: 100 });
    const date = addDays(localDateString(), 2);
    const res = await api().post('/api/showtimes').set(admin.auth).send({
      movieId: String(movie._id), theaterId: String(theater._id), screen: '1', date, time: '6:00 PM', price: 200, totalSeats: 60,
    }).expect(201);
    assert.equal(new Date(res.body.endsAt) - toInstant(date, '6:00 PM'), 150 * 60000);
  });
});
