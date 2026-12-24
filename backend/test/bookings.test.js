const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer, registerUser, createAdmin, createShowtime, moveShowtimeTo, startCheckout, customer, sign, Promo, Showtime,
} = require('./helpers');
const Booking = require('../src/models/Booking');

describe('bookings and payments', () => {
  let srv;
  let api;
  let fake;
  let alice;
  let bob;
  let showtime;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    fake = srv.razorpay;
  });
  after(() => srv.stop());
  beforeEach(async () => {
    await srv.reset();
    fake.refunds.length = 0;
    fake.failRefunds = false;
    alice = await registerUser(api, { name: 'Alice' });
    bob = await registerUser(api, { name: 'Bob' });
    ({ showtime } = await createShowtime({ price: 250 }));
  });

  const confirm = (u, bookingId, body) => api().put(`/api/bookings/${bookingId}/confirm`).set(u.auth).send(body);

  it('prices on the server: client totals are ignored, fee is 5%', async () => {
    await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(alice.auth).send({ seats: ['A1', 'A2', 'A3'] });
    const res = await api().post('/api/bookings/pending').set(alice.auth).send({
      showtimeId: showtime._id, seats: ['A1', 'A2', 'A3'], customerDetails: customer,
      totalAmount: 1, status: 'confirmed', paymentDetails: { number: '4111111111111111', cvv: '123' },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'pending');
    assert.equal(res.body.subtotal, 750);
    assert.equal(res.body.convenienceFee, 38); // round(750 × 5%) = round(37.5)
    assert.equal(res.body.totalAmount, 788);
    assert.equal(res.body.bookingId, res.body._id);
    const stored = await Booking.findById(res.body._id).lean();
    assert.equal(JSON.stringify(stored).includes('4111'), false, 'card data is never stored');
    const quote = await api().post('/api/bookings/quote').set(alice.auth).send({ showtimeId: showtime._id, seats: ['A1', 'A2', 'A3'] });
    assert.equal(quote.body.totalAmount, 788, 'quote uses the same formula');
  });

  it('the Razorpay order amount comes from the booking, not the client', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['B1']);
    assert.equal(order.amount, booking.totalAmount * 100);
    assert.equal(fake.orders.get(order.id).amount, booking.totalAmount * 100);
    assert.equal(order.keyId, 'rzp_test_fakekey');
    // Asking again reuses the same order
    const again = await api().post('/api/payments/razorpay/order').set(alice.auth).send({ bookingId: booking._id });
    assert.equal(again.body.id, order.id);
    // Bob can't create an order for Alice's booking
    const other = await api().post('/api/payments/razorpay/order').set(bob.auth).send({ bookingId: booking._id });
    assert.equal(other.status, 404);
  });

  it('full happy path: pay, confirm, seats booked, history, confirmation code', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['C4', 'C5']);
    const paid = fake.pay(order.id);
    const res = await confirm(alice, booking._id, paid);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'confirmed');
    assert.match(res.body.confirmationCode, /^FLX-[A-Z0-9]{8}$/);
    assert.equal(res.body.movieId.title.startsWith('Movie'), true);
    assert.equal(res.body.showtimeId.time, '6:00 PM');
    assert.equal(res.body.customerName, 'Asha Rao');

    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.get('C4').state, 'booked');
    assert.equal(st.bookedCount, 2);
    const seatView = await api().get(`/api/showtimes/${showtime._id}/seats`).set(bob.auth);
    assert.equal(seatView.body.seatLayout.C['4'].status, 'reserved');
    assert.equal(seatView.body.availableSeats, 48);

    const reserve = await api().post(`/api/showtimes/${showtime._id}/reserve-seats`).set(alice.auth).send({ seats: ['C4', 'C5'] });
    assert.equal(reserve.status, 200, 'reserve-seats confirms seats the user paid for');

    const again = await confirm(alice, booking._id, paid);
    assert.equal(again.status, 200, 'confirm is idempotent');

    const history = await api().get('/api/bookings').set(alice.auth);
    assert.equal(history.body.length, 1);
    assert.equal(history.body[0].status, 'confirmed');

    const own = await api().get(`/api/bookings/confirmation/${res.body.confirmationCode}`).set(alice.auth);
    assert.equal(own.body.customerEmail, 'asha@example.com');
    const stranger = await api().get(`/api/bookings/confirmation/${res.body.confirmationCode}`).set(bob.auth);
    assert.equal(stranger.status, 200);
    assert.equal(stranger.body.customerEmail, 'a***@example.com');
    assert.equal(stranger.body.customerPhone, '******3210');
    assert.equal(stranger.body.payment, undefined);

    const profile = await api().get('/api/users/profile').set(alice.auth);
    assert.equal(profile.body.totalBookings, 1);
  });

  it('a bad payment signature is rejected and nothing is booked', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['D1']);
    const paid = fake.pay(order.id);
    const res = await confirm(alice, booking._id, { ...paid, signature: sign(order.id, paid.paymentId, 'wrong_secret') });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Payment verification failed');
    assert.equal(res.body.reason, 'bad_signature');
    assert.equal((await Booking.findById(booking._id)).status, 'pending');
    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.get('D1').state, 'locked');
    assert.equal(st.bookedCount, 0);
  });

  it('rejects a valid signature for a different order, and a payment for the wrong amount', async () => {
    const a = await startCheckout(api, alice, showtime._id, ['E1']);
    const b = await startCheckout(api, bob, showtime._id, ['E2']);
    // Bob pays his own (cheap) order and tries to use it for Alice's booking id? Not his booking: 404.
    const bobPaid = fake.pay(b.order.id);
    assert.equal((await confirm(bob, a.booking._id, bobPaid)).status, 404);
    // Alice reuses Bob's validly signed payment on her booking: order mismatch.
    const swapped = await confirm(alice, a.booking._id, bobPaid);
    assert.equal(swapped.status, 400);
    assert.equal(swapped.body.reason, 'order_mismatch');
    // Alice's order paid with too little money (signature is valid, amount is not).
    const cheap = fake.pay(a.order.id, { amount: 100 });
    const res = await confirm(alice, a.booking._id, cheap);
    assert.equal(res.status, 400);
    assert.equal(res.body.reason, 'payment_mismatch');
    // A failed payment
    const failed = fake.pay(a.order.id, { status: 'failed' });
    assert.equal((await confirm(alice, a.booking._id, failed)).status, 400);
    assert.equal((await Booking.findById(a.booking._id)).status, 'pending');
  });

  it('captures an authorized payment before confirming', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['A9']);
    const paid = fake.pay(order.id, { status: 'authorized' });
    const res = await confirm(alice, booking._id, paid);
    assert.equal(res.status, 200);
    assert.equal(fake.payments.get(paid.paymentId).status, 'captured');
  });

  it('if the hold expired and someone else took the seat during payment: 409 and a full refund', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['B5']);
    await Showtime.collection.updateOne({ _id: showtime._id }, { $set: { 'seats.B5.expiresAt': new Date(Date.now() - 1000) } });
    const bobCheckout = await startCheckout(api, bob, showtime._id, ['B5']);
    assert.equal((await confirm(bob, bobCheckout.booking._id, fake.pay(bobCheckout.order.id))).status, 200);

    const res = await confirm(alice, booking._id, fake.pay(order.id));
    assert.equal(res.status, 409);
    assert.equal(res.body.refund.status, 'processed');
    assert.equal(fake.refunds.length, 1);
    assert.equal(fake.refunds[0].amount, booking.totalAmount * 100);
    const b = await Booking.findById(booking._id);
    assert.equal(b.status, 'cancelled');
    assert.equal(b.cancelReason, 'seat_conflict');
  });

  it('if the hold expired but nobody took the seat, the payment still books it', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['B6']);
    await Showtime.collection.updateOne({ _id: showtime._id }, { $set: { 'seats.B6.expiresAt': new Date(Date.now() - 1000) } });
    const res = await confirm(alice, booking._id, fake.pay(order.id));
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'confirmed');
  });

  it('cancel: full refund up to 2 hours before, refused after', async () => {
    const { booking, order } = await startCheckout(api, alice, showtime._id, ['C1', 'C2']);
    await confirm(alice, booking._id, fake.pay(order.id));

    assert.equal((await api().put(`/api/bookings/${booking._id}/cancel`).set(bob.auth)).status, 404, 'not your booking');

    await moveShowtimeTo(showtime._id, 1.5);
    const late = await api().put(`/api/bookings/${booking._id}/cancel`).set(alice.auth);
    assert.equal(late.status, 409);

    await moveShowtimeTo(showtime._id, 3);
    const ok = await api().put(`/api/bookings/${booking._id}/cancel`).set(alice.auth);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.booking.status, 'cancelled');
    assert.equal(ok.body.booking.refund.status, 'processed');
    assert.equal(fake.refunds[0].amount, booking.totalAmount * 100);
    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.has('C1'), false);
    assert.equal(st.bookedCount, 0);
    assert.equal((await api().put(`/api/bookings/${booking._id}/cancel`).set(alice.auth)).status, 409, 'only once');
  });

  it('cancel-pending releases the seats', async () => {
    const { booking } = await startCheckout(api, alice, showtime._id, ['D5']);
    const res = await api().put(`/api/bookings/${booking._id}/cancel-pending`).set(alice.auth);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.released, ['D5']);
    assert.equal((await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(bob.auth).send({ seats: ['D5'] })).status, 200);
  });

  it('a pending booking needs seats locked by the same user', async () => {
    await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(alice.auth).send({ seats: ['A4'] });
    const res = await api().post('/api/bookings/pending').set(bob.auth).send({ showtimeId: showtime._id, seats: ['A4'], customerDetails: customer });
    assert.equal(res.status, 409);
  });

  it('other users cannot read a booking by id', async () => {
    const { booking } = await startCheckout(api, alice, showtime._id, ['E5']);
    assert.equal((await api().get(`/api/bookings/${booking._id}`).set(alice.auth)).status, 200);
    assert.equal((await api().get(`/api/bookings/${booking._id}`).set(bob.auth)).status, 404);
    const admin = await createAdmin(api);
    assert.equal((await api().get(`/api/bookings/${booking._id}`).set(admin.auth)).status, 200);
  });

  describe('promo codes', () => {
    beforeEach(async () => {
      await Promo.create([
        { code: 'MORNING30', title: 'Morning', type: 'discount', discount: 30, beforeHour: 12 },
        { code: 'FLAT10', title: 'Flat', type: 'discount', discount: 10 },
        { code: 'BOGO', title: 'BOGO', type: 'bogo', discount: 50, minSeats: 2, membersOnly: true },
        { code: 'POPCORN', title: 'Combo', type: 'combo' },
        { code: 'OLD', title: 'Old', type: 'discount', discount: 50, validUntil: new Date('2020-01-01') },
      ]);
    });

    const quote = (code, seats = ['A1', 'A2', 'A3']) =>
      api().post('/api/bookings/quote').set(alice.auth).send({ showtimeId: showtime._id, seats, promoCode: code });

    it('applies valid codes on the server', async () => {
      const flat = await quote('flat10');
      assert.equal(flat.status, 200);
      assert.equal(flat.body.discount, 75);
      assert.equal(flat.body.totalAmount, 750 + 38 - 75);
      const bogo = await quote('BOGO');
      assert.equal(bogo.body.discount, 250, 'one free ticket out of three');
    });

    it('rejects codes whose conditions are not met', async () => {
      assert.equal((await quote('MORNING30')).status, 400, '6 PM show');
      assert.equal((await quote('POPCORN')).status, 400, 'redeemed at the theater');
      assert.equal((await quote('OLD')).status, 400, 'expired');
      assert.equal((await quote('NOPE')).status, 400);
      assert.equal((await quote('BOGO', ['A1'])).status, 400, 'needs 2 seats');
    });

    it('stores the discount on the booking and charges the discounted amount', async () => {
      const { booking, order } = await startCheckout(api, alice, showtime._id, ['B1', 'B2'], { promoCode: 'FLAT10' });
      assert.equal(booking.discount, 50);
      assert.equal(booking.promoCode, 'FLAT10');
      assert.equal(order.amount, (500 + 25 - 50) * 100);
    });
  });
});
