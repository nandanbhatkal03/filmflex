const { describe, it, before, after, beforeEach, mock } = require('node:test');
const pino = require('pino');
const assert = require('node:assert/strict');
const {
  startTestServer, registerUser, createAdmin, createShowtime, moveShowtimeTo, startCheckout, payAndNotify, sendWebhook,
  customer, Promo, Showtime,
} = require('./helpers');
const Booking = require('../src/models/Booking');
const WebhookEvent = require('../src/models/WebhookEvent');
const payments = require('../src/services/paymentService');
const bookingService = require('../src/services/bookingService');
const seatService = require('../src/services/seatService');
const paymentLog = require('../src/utils/logger').forArea('payment');

describe('bookings and Stripe payments', () => {
  let srv;
  let api;
  let fake;
  let alice;
  let bob;
  let showtime;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
    fake = srv.stripe;
  });
  after(() => srv.stop());
  beforeEach(async () => {
    await srv.reset();
    fake.refunds.length = 0;
    fake.sessions.clear();
    fake.failRefunds = false;
    fake.unreachable = false;
    alice = await registerUser(api, { name: 'Alice' });
    bob = await registerUser(api, { name: 'Bob' });
    ({ showtime } = await createShowtime({ price: 250, totalSeats: 100 }));
  });

  /** Makes a booking's seat hold (and the seat locks) end a minute ago. */
  async function expireHold(bookingId, seats) {
    const past = new Date(Date.now() - 60 * 1000);
    const set = {};
    for (const s of seats) set[`seats.${s}.expiresAt`] = past;
    await Showtime.collection.updateOne({ _id: showtime._id }, { $set: set });
    await Booking.updateOne({ _id: bookingId }, { $set: { expiresAt: past } });
  }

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

  it('creates a Stripe Checkout session from the booking: INR, server amount, cards only, 31-minute session, 5-minute hold', async () => {
    const before = Date.now();
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['B1']);
    const session = fake.sessions.get(checkout.sessionId);
    assert.ok(checkout.url.startsWith('https://checkout.stripe.com/'));
    assert.equal(session.amount_total, booking.totalAmount * 100);
    assert.equal(session.currency, 'inr');
    assert.deepEqual(session.params.allowed_payment_method_types, ['card']);
    assert.equal(session.metadata.bookingId, booking._id);
    assert.match(session.params.success_url, new RegExp(`/booking/return\\?booking=${booking._id}&session_id=\\{CHECKOUT_SESSION_ID\\}$`));
    const sessionMinutes = (session.expires_at * 1000 - before) / 60000;
    assert.ok(sessionMinutes >= 30.9 && sessionMinutes <= 31.1, `session lives ${sessionMinutes} min (Stripe minimum is 30)`);
    const holdMinutes = (new Date(checkout.holdExpiresAt).getTime() - before) / 60000;
    assert.ok(holdMinutes > 4.9 && holdMinutes <= 5.1, `hold renewed to ${holdMinutes} min`);
    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.get('B1').expiresAt.getTime(), new Date(checkout.holdExpiresAt).getTime(), 'seat lock matches the hold');

    // Asking again resumes the same session and does not renew the hold.
    const again = await api().post('/api/payments/checkout-session').set(alice.auth).send({ bookingId: booking._id });
    assert.equal(again.body.sessionId, checkout.sessionId);
    assert.equal(again.body.holdExpiresAt, checkout.holdExpiresAt);
    assert.equal(fake.sessions.size, 1);
    // Bob can't pay for Alice's booking.
    assert.equal((await api().post('/api/payments/checkout-session').set(bob.auth).send({ bookingId: booking._id })).status, 404);
  });

  it('full happy path: Stripe webhook confirms, seats booked, history, confirmation code', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['C4', 'C5']);
    assert.equal((await api().get(`/api/bookings/${booking._id}`).set(alice.auth)).body.status, 'pending', 'not confirmed by the redirect');

    const { res } = await payAndNotify(api, fake, checkout.sessionId);
    assert.equal(res.status, 200);
    assert.equal(res.body.outcome, 'confirmed');

    const b = (await api().get(`/api/bookings/${booking._id}`).set(alice.auth)).body;
    assert.equal(b.status, 'confirmed');
    assert.match(b.confirmationCode, /^FLX-[A-Z0-9]{8}$/);
    assert.ok(b.payment.paymentIntentId.startsWith('pi_test_'));
    assert.equal(b.payment.amount, booking.totalAmount * 100);
    assert.equal(b.movieId.title.startsWith('Movie'), true);

    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.get('C4').state, 'booked');
    assert.equal(st.bookedCount, 2);
    const seatView = await api().get(`/api/showtimes/${showtime._id}/seats`).set(bob.auth);
    assert.equal(seatView.body.seatLayout.C['4'].status, 'reserved');
    assert.equal(seatView.body.availableSeats, 98);
    assert.equal((await api().post(`/api/showtimes/${showtime._id}/reserve-seats`).set(alice.auth).send({ seats: ['C4', 'C5'] })).status, 200);

    const history = await api().get('/api/bookings').set(alice.auth);
    assert.equal(history.body.length, 1);
    assert.equal(history.body[0].status, 'confirmed');

    const own = await api().get(`/api/bookings/confirmation/${b.confirmationCode}`).set(alice.auth);
    assert.equal(own.body.customerEmail, 'asha@example.com');
    const stranger = await api().get(`/api/bookings/confirmation/${b.confirmationCode}`).set(bob.auth);
    assert.equal(stranger.status, 200);
    assert.equal(stranger.body.customerEmail, 'a***@example.com');
    assert.equal(stranger.body.customerPhone, '******3210');
    assert.equal(stranger.body.payment, undefined);
    assert.equal((await api().get('/api/users/profile').set(alice.auth)).body.totalBookings, 1);
  });

  it('duplicate webhook deliveries are processed once', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['D1', 'D2']);
    const event = fake.pay(checkout.sessionId);
    const first = await sendWebhook(api, event);
    const second = await sendWebhook(api, event);
    assert.equal(first.body.outcome, 'confirmed');
    assert.equal(second.status, 200, 'Stripe must get a 2xx or it retries');
    assert.equal(second.body.duplicate, true);
    // A different event about the same payment (e.g. async_payment_succeeded) is also a no-op.
    const other = fake.event('checkout.session.async_payment_succeeded', event.data.object);
    assert.equal((await sendWebhook(api, other)).body.outcome, 'already_processed');
    // Two copies arriving at the same moment.
    const raced = fake.event('checkout.session.completed', event.data.object);
    const [r1, r2] = await Promise.all([sendWebhook(api, raced), sendWebhook(api, raced)]);
    assert.deepEqual([r1.status, r2.status], [200, 200]);
    assert.equal([r1.body, r2.body].filter((x) => x.duplicate).length, 1);

    const st = await Showtime.findById(showtime._id);
    assert.equal(st.bookedCount, 2, 'seats counted once');
    assert.equal((await Booking.findById(booking._id)).status, 'confirmed');
    assert.equal(await WebhookEvent.countDocuments(), 3);
  });

  // No multi-document transactions (standalone MongoDB): a confirmation that stops halfway
  // must be finished by Stripe's next delivery, never left paid-but-pending.
  it('a confirmation that failed after booking the seats is finished by the retry, seats counted once', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F1', 'F2']);
    const event = fake.pay(checkout.sessionId);
    const original = seatService.bookSeats;
    seatService.bookSeats = async (b) => {
      await original(b);
      throw new Error('lost the database connection');
    };
    let first;
    try {
      first = await sendWebhook(api, event);
    } finally {
      seatService.bookSeats = original;
    }
    assert.equal(first.status, 500, 'Stripe gets an error, so it retries');
    const half = await Booking.findById(booking._id);
    assert.equal(half.status, 'pending');
    assert.ok(half.payment.paymentIntentId, 'the payment claim was saved before the failure');

    const retry = await sendWebhook(api, event);
    assert.equal(retry.status, 200);
    assert.equal(retry.body.outcome, 'confirmed');
    assert.equal((await Booking.findById(booking._id)).status, 'confirmed');
    assert.equal((await Showtime.findById(showtime._id)).bookedCount, 2, 'seats counted once');
    assert.equal(fake.refunds.length, 0, 'its own seats are not mistaken for a conflict');
    const again = fake.event('checkout.session.async_payment_succeeded', event.data.object);
    assert.equal((await sendWebhook(api, again)).body.outcome, 'already_processed');
  });

  it('an event left "processing" by a crashed run is taken over after the lease, not while it may be in flight', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['G1']);
    const event = fake.pay(checkout.sessionId);
    const session = event.data.object;
    // What a crash right after the payment claim leaves behind.
    await WebhookEvent.create({ _id: event.id, type: event.type });
    await Booking.updateOne({ _id: booking._id }, {
      $set: { 'payment.paymentIntentId': session.payment_intent, 'payment.status': 'paid', 'payment.amount': session.amount_total, 'payment.currency': 'inr' },
    });

    const inFlight = await sendWebhook(api, event);
    assert.equal(inFlight.body.duplicate, true, 'a recent record may be a run still working');
    assert.equal((await Booking.findById(booking._id)).status, 'pending');

    await WebhookEvent.collection.updateOne({ _id: event.id }, { $set: { updatedAt: new Date(Date.now() - 10 * 60 * 1000) } });
    const takeover = await sendWebhook(api, event);
    assert.equal(takeover.body.outcome, 'confirmed');
    assert.equal((await WebhookEvent.findById(event.id)).status, 'done');
    assert.equal((await Booking.findById(booking._id)).status, 'confirmed');
    assert.equal((await Showtime.findById(showtime._id)).bookedCount, 1);
  });

  it('a refund interrupted halfway is completed by the retry, exactly once', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['H1']);
    const event = fake.pay(checkout.sessionId, { amount_total: 100 }); // mismatch: must be refunded
    const original = payments.refundPayment;
    payments.refundPayment = async () => {
      throw new Error('process stopped before calling Stripe');
    };
    let first;
    try {
      first = await sendWebhook(api, event);
    } finally {
      payments.refundPayment = original;
    }
    assert.equal(first.status, 500);
    const half = await Booking.findById(booking._id);
    assert.equal(half.status, 'cancelled');
    assert.equal(half.refund && half.refund.status, undefined, 'no refund recorded yet');

    const retry = await sendWebhook(api, event);
    assert.equal(retry.body.outcome, 'refunded_payment_mismatch');
    assert.equal((await Booking.findById(booking._id)).refund.status, 'processed');
    assert.equal(fake.refunds.length, 1);
    const later = fake.event('checkout.session.async_payment_succeeded', event.data.object);
    assert.equal((await sendWebhook(api, later)).body.outcome, 'already_processed');
    assert.equal(fake.refunds.length, 1, 'refunded once');
  });

  it('rejects webhooks with a bad, missing or replayed-with-changes signature', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['E1']);
    const event = fake.pay(checkout.sessionId);
    const wrongSecret = await sendWebhook(api, event, { secret: 'whsec_not_the_right_secret' });
    assert.equal(wrongSecret.status, 400);
    assert.match(wrongSecret.body.message, /signature verification failed/);
    const missing = await api().post('/api/payments/stripe/webhook').set('Content-Type', 'application/json').send(JSON.stringify(event));
    assert.equal(missing.status, 400);
    // Signed for one body, sent with another (amount changed in transit).
    const signature = payments.signForTests(JSON.stringify(event), 'whsec_test_secret_for_tests');
    const tampered = { ...event, data: { object: { ...event.data.object, amount_total: 100 } } };
    assert.equal((await sendWebhook(api, tampered, { signature })).status, 400);

    assert.equal((await Booking.findById(booking._id)).status, 'pending');
    const st = await Showtime.findById(showtime._id);
    assert.equal(st.seats.get('E1').state, 'locked');
    assert.equal(st.bookedCount, 0);
    assert.equal(await WebhookEvent.countDocuments(), 0, 'unverified events are not recorded');
  });

  it('a signed event whose amount or currency does not match the booking is refunded, not confirmed', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['E2']);
    const { res } = await payAndNotify(api, fake, checkout.sessionId, { amount_total: 100 });
    assert.equal(res.body.outcome, 'refunded_payment_mismatch');
    const b = await Booking.findById(booking._id);
    assert.equal(b.status, 'cancelled');
    assert.equal(b.refund.status, 'processed');
    assert.equal(fake.refunds.length, 1);
    assert.equal((await Showtime.findById(showtime._id)).bookedCount, 0);
    assert.equal((await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(bob.auth).send({ seats: ['E2'] })).status, 200, 'seat released');
  });

  it('ignores live-mode events and sessions that do not belong to FilmFlex', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['E3']);
    const live = fake.pay(checkout.sessionId);
    live.livemode = true;
    assert.equal((await sendWebhook(api, live)).body.outcome, 'ignored_livemode');
    assert.equal((await Booking.findById(booking._id)).status, 'pending');

    const foreign = fake.event('checkout.session.completed', { id: 'cs_test_other_app', object: 'checkout.session', status: 'complete', payment_status: 'paid', mode: 'payment', currency: 'usd', amount_total: 500, metadata: {}, client_reference_id: null, payment_intent: 'pi_other' });
    assert.equal((await sendWebhook(api, foreign)).body.outcome, 'ignored_not_flimflex');
    assert.equal(fake.refunds.length, 0, 'never refunds payments it did not create');
  });

  describe('seat hold (5 min) vs Stripe session (31 min)', () => {
    it('when the hold ends, the sweeper closes the Stripe session and frees the seats', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F1']);
      await expireHold(booking._id, ['F1']);
      await bookingService.sweep();
      assert.equal(fake.sessions.get(checkout.sessionId).status, 'expired', 'session can no longer be paid');
      const b = await Booking.findById(booking._id);
      assert.equal(b.status, 'expired');
      assert.equal(b.payment.status, 'expired');
      assert.equal((await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(bob.auth).send({ seats: ['F1'] })).status, 200);
      // Stripe then reports the expiry: harmless.
      assert.equal((await sendWebhook(api, fake.expireEvent(checkout.sessionId))).body.outcome, 'expired');
      assert.equal((await api().post('/api/payments/checkout-session').set(alice.auth).send({ bookingId: booking._id })).status, 409);
    });

    it('if Stripe is unreachable, the sweeper retries instead of dropping the session', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F2']);
      await expireHold(booking._id, ['F2']);
      fake.unreachable = true;
      await bookingService.sweep();
      assert.equal((await Booking.findById(booking._id)).status, 'pending');
      fake.unreachable = false;
      await bookingService.sweep();
      assert.equal((await Booking.findById(booking._id)).status, 'expired');
      assert.equal(fake.sessions.get(checkout.sessionId).status, 'expired');
    });

    it('paid at the last moment and someone else took the seat: full refund', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F3']);
      const lateEvent = fake.pay(checkout.sessionId); // paid, but the webhook is delayed
      await expireHold(booking._id, ['F3']);
      await bookingService.sweep(); // can't close a completed session: leaves it to the webhook
      assert.equal((await Booking.findById(booking._id)).status, 'pending');

      const bobs = await startCheckout(api, bob, showtime._id, ['F3']);
      assert.equal((await payAndNotify(api, fake, bobs.checkout.sessionId)).res.body.outcome, 'confirmed');

      const res = await sendWebhook(api, lateEvent);
      assert.equal(res.body.outcome, 'refunded_seat_conflict');
      const b = await Booking.findById(booking._id);
      assert.equal(b.status, 'cancelled');
      assert.equal(b.cancelReason, 'seat_conflict');
      assert.equal(b.refund.status, 'processed');
      assert.equal(fake.refunds.length, 1);
      assert.equal(fake.refunds[0].amount, booking.totalAmount * 100);
      assert.equal(fake.refunds[0].payment_intent, lateEvent.data.object.payment_intent);
      const history = await api().get('/api/bookings').set(alice.auth);
      assert.equal(history.body[0].refund.status, 'processed', 'the refunded booking shows in history');
    });

    it('paid at the last moment and the seat is still free: confirmed', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F4']);
      const lateEvent = fake.pay(checkout.sessionId);
      await expireHold(booking._id, ['F4']);
      await bookingService.sweep();
      assert.equal((await sendWebhook(api, lateEvent)).body.outcome, 'confirmed');
      assert.equal((await Booking.findById(booking._id)).status, 'confirmed');
    });

    it('paid but the webhook never came: flagged once, still pending, confirmed when the event is replayed', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F6']);
      const event = fake.pay(checkout.sessionId); // Stripe took the money; the event is not delivered
      await expireHold(booking._id, ['F6']);
      // The service logs through pino; capture every warning it writes, whatever the log level.
      const warnings = [];
      const capture = pino({ level: 'warn' }, { write: (line) => warnings.push(JSON.parse(line).msg) });
      const logged = mock.method(paymentLog, 'warn', (...args) => capture.warn(...args));
      try {
        await bookingService.sweep();
        await bookingService.sweep(); // already reported: no second warning, no second Stripe call
      } finally {
        logged.mock.restore();
      }
      const flagged = await Booking.findById(booking._id);
      assert.equal(flagged.status, 'pending', 'only the signed webhook may confirm it');
      assert.ok(flagged.payment.awaitingWebhookSince);
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /stripe listen/);
      assert.equal((await sendWebhook(api, event)).body.outcome, 'confirmed'); // `stripe events resend`
      assert.equal((await Booking.findById(booking._id)).status, 'confirmed');
    });

    it('checkout.session.expired from Stripe releases the seats', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['F5']);
      assert.equal((await sendWebhook(api, fake.expireEvent(checkout.sessionId))).body.outcome, 'expired');
      assert.equal((await Booking.findById(booking._id)).status, 'expired');
      assert.equal((await Showtime.findById(showtime._id)).seats.has('F5'), false);
    });

    it('starting over replaces the old pending booking and closes its session', async () => {
      const first = await startCheckout(api, alice, showtime._id, ['F6']);
      const second = await api().post('/api/bookings/pending').set(alice.auth).send({ showtimeId: showtime._id, seats: ['F6'], customerDetails: customer });
      assert.equal(second.status, 201);
      assert.equal(fake.sessions.get(first.checkout.sessionId).status, 'expired');
      assert.equal((await Booking.findById(first.booking._id)).cancelReason, 'replaced');
    });
  });

  it('cancel-pending closes the Stripe session; a payment that slipped through is refunded', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['G1']);
    const res = await api().put(`/api/bookings/${booking._id}/cancel-pending`).set(alice.auth);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.released, ['G1']);
    assert.equal(fake.sessions.get(checkout.sessionId).status, 'expired');
    assert.equal((await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(bob.auth).send({ seats: ['G1'] })).status, 200);

    const other = await startCheckout(api, alice, showtime._id, ['G2']);
    const paid = fake.pay(other.checkout.sessionId); // paid in another tab just before cancelling
    await api().put(`/api/bookings/${other.booking._id}/cancel-pending`).set(alice.auth);
    assert.equal((await sendWebhook(api, paid)).body.outcome, 'refunded_payment_cancelled');
    assert.equal((await Booking.findById(other.booking._id)).refund.status, 'processed');
  });

  it('cancel: full refund up to 2 hours before, refused after; refund updates arrive by webhook', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['C1', 'C2']);
    await payAndNotify(api, fake, checkout.sessionId);

    assert.equal((await api().put(`/api/bookings/${booking._id}/cancel`).set(bob.auth)).status, 404, 'not your booking');
    await moveShowtimeTo(showtime._id, 1.5);
    assert.equal((await api().put(`/api/bookings/${booking._id}/cancel`).set(alice.auth)).status, 409);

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

    // Later, Stripe reports the refund failed (e.g. the card was closed).
    const refund = { ...fake.refunds[0], status: 'failed', failure_reason: 'expired_or_canceled_card' };
    assert.equal((await sendWebhook(api, fake.event('refund.failed', refund))).body.outcome, 'refund_failed');
    const b = await Booking.findById(booking._id);
    assert.equal(b.refund.status, 'failed');
    assert.equal(b.refund.error, 'expired_or_canceled_card');
  });

  it('if Stripe refuses the refund, the cancellation still happens and says so', async () => {
    const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['C6']);
    await payAndNotify(api, fake, checkout.sessionId);
    fake.failRefunds = true;
    const res = await api().put(`/api/bookings/${booking._id}/cancel`).set(alice.auth);
    assert.equal(res.status, 200);
    assert.equal(res.body.booking.refund.status, 'failed');
    assert.match(res.body.message, /refund could not be requested automatically/);
  });

  it('payments are disabled with a clear 503 until the webhook secret is set', async () => {
    payments.setClientForTests(fake.client, '');
    try {
      await api().post(`/api/showtimes/${showtime._id}/lock-seats`).set(alice.auth).send({ seats: ['H1'] });
      const pending = await api().post('/api/bookings/pending').set(alice.auth).send({ showtimeId: showtime._id, seats: ['H1'], customerDetails: customer });
      assert.equal(pending.status, 201, JSON.stringify(pending.body));
      const res = await api().post('/api/payments/checkout-session').set(alice.auth).send({ bookingId: pending.body._id });
      assert.equal(res.status, 503);
      assert.match(res.body.message, /STRIPE_WEBHOOK_SECRET/);
      assert.equal(fake.sessions.size, 0);
      assert.match((await api().get('/api/health')).body.stripe, /missing STRIPE_WEBHOOK_SECRET/);
    } finally {
      payments.setClientForTests(fake.client, 'whsec_test_secret_for_tests');
    }
  });

  it('history shows only paid bookings', async () => {
    const abandoned = await startCheckout(api, alice, showtime._id, ['I1']);
    await api().put(`/api/bookings/${abandoned.booking._id}/cancel-pending`).set(alice.auth);
    const paid = await startCheckout(api, alice, showtime._id, ['I2']);
    await payAndNotify(api, fake, paid.checkout.sessionId);
    const history = await api().get('/api/bookings').set(alice.auth);
    assert.deepEqual(history.body.map((b) => b.seats.join()), ['I2']);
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

  it('the old client-side confirm endpoint is gone', async () => {
    const { booking } = await startCheckout(api, alice, showtime._id, ['E6']);
    const res = await api().put(`/api/bookings/${booking._id}/confirm`).set(alice.auth).send({ paymentId: 'x', orderId: 'y', signature: 'z' });
    assert.equal(res.status, 404);
    assert.equal((await Booking.findById(booking._id)).status, 'pending');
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

    it('charges the discounted amount on Stripe', async () => {
      const { booking, checkout } = await startCheckout(api, alice, showtime._id, ['B1', 'B2'], { promoCode: 'FLAT10' });
      assert.equal(booking.discount, 50);
      assert.equal(booking.promoCode, 'FLAT10');
      assert.equal(fake.sessions.get(checkout.sessionId).amount_total, (500 + 25 - 50) * 100);
    });
  });
});
