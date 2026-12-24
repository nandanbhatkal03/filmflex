const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, registerUser, createShowtime, customer, Showtime } = require('./helpers');
const Booking = require('../src/models/Booking');
const { sweepExpired } = require('../src/services/seatService');

describe('seat locking', () => {
  let srv;
  let api;
  let alice;
  let bob;
  let showtime;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
  });
  after(() => srv.stop());
  beforeEach(async () => {
    await srv.reset();
    alice = await registerUser(api, { name: 'Alice' });
    bob = await registerUser(api, { name: 'Bob' });
    ({ showtime } = await createShowtime());
  });

  const lock = (u, seats) => api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(u.auth).send({ seats });
  const layout = (u) => {
    const r = api().get(`/api/showtimes/${showtime._id}/seats`);
    return u ? r.set(u.auth) : r;
  };

  it('returns the layout shape the seat grid expects', async () => {
    const res = await layout();
    assert.equal(res.status, 200);
    assert.equal(res.body.price, 200);
    assert.equal(res.body.totalSeats, 50);
    assert.deepEqual(Object.keys(res.body.seatLayout), ['A', 'B', 'C', 'D', 'E']);
    assert.deepEqual(res.body.seatLayout.A['1'], { id: 'A1', status: 'available' });
    assert.equal(Object.keys(res.body.seatLayout.A).length, 10);
  });

  it('two users booking the same seat at the same moment: exactly one wins', async () => {
    const results = await Promise.all([lock(alice, ['C5', 'C6']), lock(bob, ['C6', 'C7'])]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409]);
    const loser = results.find((r) => r.status === 409);
    assert.deepEqual(loser.body.unavailableSeats, ['C6']);
    // The loser got nothing at all (all-or-nothing): C7 or C5 stays free for them
    const st = await Showtime.findById(showtime._id);
    const holders = new Set([...st.seats.values()].map((s) => s.holder));
    assert.equal(holders.size, 1);
  });

  it('runs 20 concurrent attempts on one seat and only one succeeds', async () => {
    const users = await Promise.all(Array.from({ length: 20 }, () => registerUser(api)));
    const results = await Promise.all(users.map((u) => lock(u, ['A1'])));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 19);
  });

  it('shows my own locks as available to me and locked to others; re-locking extends', async () => {
    const first = await lock(alice, ['B2']);
    assert.equal(first.status, 200);
    const mine = await layout(alice);
    assert.deepEqual(mine.body.seatLayout.B['2'], { id: 'B2', status: 'available', lockedByYou: true });
    const theirs = await layout(bob);
    assert.equal(theirs.body.seatLayout.B['2'].status, 'locked');
    const anon = await layout();
    assert.equal(anon.body.seatLayout.B['2'].status, 'locked');
    const again = await lock(alice, ['B2']);
    assert.equal(again.status, 200);
    assert.ok(new Date(again.body.lockedUntil) >= new Date(first.body.lockedUntil));
  });

  it('locks last 5 minutes', async () => {
    const before = Date.now();
    const res = await lock(alice, ['D1']);
    const ms = new Date(res.body.lockedUntil).getTime() - before;
    assert.ok(ms > 4.9 * 60000 && ms <= 5 * 60000 + 2000, `lock lasted ${ms}ms`);
  });

  it('an expired lock frees the seat for someone else, and the sweeper cleans up', async () => {
    assert.equal((await lock(alice, ['E3'])).status, 200);
    assert.equal((await lock(bob, ['E3'])).status, 409);
    // Let Alice's pending booking exist, then make the lock 6 minutes old.
    const pending = await api().post('/api/bookings/pending').set(alice.auth).send({ showtimeId: showtime._id, seats: ['E3'], customerDetails: customer });
    assert.equal(pending.status, 201);
    const past = new Date(Date.now() - 60 * 1000);
    await Showtime.collection.updateOne({ _id: showtime._id }, { $set: { 'seats.E3.expiresAt': past } });
    await Booking.updateOne({ _id: pending.body._id }, { $set: { expiresAt: past } });

    assert.equal((await layout(bob)).body.seatLayout.E['3'].status, 'available', 'expired lock reads as free');
    await sweepExpired();
    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.has('E3'), false, 'sweeper removed the lock');
    assert.equal((await Booking.findById(pending.body._id)).status, 'expired');
    assert.equal((await lock(bob, ['E3'])).status, 200);
    // Alice can no longer create a booking for the seat she lost
    const late = await api().post('/api/bookings/pending').set(alice.auth).send({ showtimeId: showtime._id, seats: ['E3'], customerDetails: customer });
    assert.equal(late.status, 409);
  });

  it('releases only my own locks', async () => {
    await lock(alice, ['A5']);
    const byBob = await api().post(`/api/showtimes/${showtime._id}/release-seats`).set(bob.auth).send({ seats: ['A5'] });
    assert.deepEqual(byBob.body.released, []);
    assert.equal((await layout(bob)).body.seatLayout.A['5'].status, 'locked');
    const byAlice = await api().post(`/api/showtimes/${showtime._id}/release-seats`).set(alice.auth).send({ seats: ['A5'] });
    assert.deepEqual(byAlice.body.released, ['A5']);
    assert.equal((await layout(bob)).body.seatLayout.A['5'].status, 'available');
  });

  it('rejects unknown seats, too many seats, anonymous locks and past or cancelled shows', async () => {
    assert.equal((await lock(alice, ['Z99'])).status, 400);
    assert.equal((await lock(alice, ['A11'])).status, 400, 'row A has 10 seats');
    assert.equal((await lock(alice, Array.from({ length: 11 }, (_, i) => `B${(i % 10) + 1}`))).status, 400);
    const anon = await api().post(`/api/showtimes/${showtime._id}/lock-seats`).send({ seats: ['A1'] });
    assert.equal(anon.status, 403, 'guest checkout is off by default');
    await Showtime.updateOne({ _id: showtime._id }, { startsAt: new Date(Date.now() - 1000) });
    assert.equal((await lock(alice, ['A1'])).status, 409);
    await Showtime.updateOne({ _id: showtime._id }, { startsAt: new Date(Date.now() + 86400000), status: 'cancelled' });
    assert.equal((await lock(alice, ['A1'])).status, 409);
  });

  it('reserve-seats never books without a verified payment', async () => {
    await lock(alice, ['C1']);
    const res = await api().post(`/api/showtimes/${showtime._id}/reserve-seats`).set(alice.auth).send({ seats: ['C1'] });
    assert.equal(res.status, 409);
    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.get('C1').state, 'locked');
    assert.equal(st.bookedCount, 0);
  });
});
