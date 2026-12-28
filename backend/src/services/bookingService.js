const Booking = require('../models/Booking');
const Showtime = require('../models/Showtime');
const Theater = require('../models/Theater');
const Movie = require('../models/Movie');
const Settings = require('../models/Settings');
const WebhookEvent = require('../models/WebhookEvent');
const { forArea } = require('../utils/logger');

const log = forArea('payment');
const bookingLog = forArea('booking');

/** How long a webhook run may stay "processing" before another delivery may take it over. */
const WEBHOOK_LEASE_MS = 2 * 60 * 1000;
const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');
const { config } = require('../config/env');
const { confirmationCode, randomToken, sha256, safeEqual } = require('../utils/tokens');
const { maskEmail, maskPhone } = require('../utils/format');
const seats = require('./seatService');
const pricing = require('./pricingService');
const payments = require('./paymentService');
const email = require('./emailService');

/**
 * An "actor" is whoever is making the request: { user } for a logged-in user,
 * { guestToken } for a guest. The seat-lock holder string is derived from it.
 */
function holderFor(actor) {
  if (actor.user) return String(actor.user._id);
  if (actor.holdToken) return `guest:${sha256(actor.holdToken)}`;
  throw ApiError.unauthorized('Log in, or provide the holdToken from lock-seats');
}

function populate(query) {
  return query
    .populate('movieId', 'title posterUrl duration genre')
    .populate('theaterId', 'name location address')
    .populate('showtimeId', 'date time screen startsAt price');
}

/** Loads a booking the actor may act on; 404 (not 403) otherwise, so ids can't be probed. */
async function loadForActor(bookingId, actor, { allowAdmin = true } = {}) {
  const booking = await Booking.findById(bookingId).select('+guestTokenHash');
  if (!booking) throw ApiError.notFound('Booking not found');
  const u = actor.user;
  const isOwner = u && booking.userId && String(booking.userId) === String(u._id);
  const isAdmin = allowAdmin && u && u.role === 'admin';
  const isGuest = !booking.userId && actor.guestToken && booking.guestTokenHash &&
    safeEqual(booking.guestTokenHash, sha256(actor.guestToken));
  if (!isOwner && !isAdmin && !isGuest) throw ApiError.notFound('Booking not found');
  return booking;
}

async function assertOnlineBookingOpen({ guest = false } = {}) {
  const s = await Settings.getSingleton();
  if (!s.featureToggles.onlineBooking) throw ApiError.unavailable('Online booking is temporarily disabled.');
  if (guest && !s.featureToggles.guestCheckout) throw ApiError.forbidden('Guest checkout is disabled. Please log in to book.');
  return s;
}

async function bookableShowtime(showtimeId) {
  const showtime = await Showtime.findById(showtimeId);
  if (!showtime) throw ApiError.notFound('Showtime not found');
  seats.assertBookable(showtime);
  const theater = await Theater.findById(showtime.theaterId).select('status name');
  if (!theater || theater.status !== 'active') throw ApiError.conflict('This theater is not accepting bookings right now.');
  return showtime;
}

/** Price breakdown for the checkout screen. Same code path as the real booking. */
async function quote({ showtimeId, seats: rawSeats, promoCode }, actor) {
  const showtime = await bookableShowtime(showtimeId);
  const seatIds = seats.validateSeatList(showtime, rawSeats);
  return pricing.quote({ showtime, seatCount: seatIds.length, promoCode, isMember: Boolean(actor.user) });
}

async function createPending(body, actor) {
  const guest = !actor.user;
  await assertOnlineBookingOpen({ guest });
  const holder = holderFor(actor);
  const showtime = await bookableShowtime(body.showtimeId);
  const seatIds = seats.validateSeatList(showtime, body.seats);

  const holdUntil = await seats.holderLockExpiry(showtime._id, seatIds, holder);
  if (!holdUntil) {
    throw ApiError.conflict('Your seat hold has expired or those seats are not held by you. Please select your seats again.');
  }

  const price = await pricing.quote({ showtime, seatCount: seatIds.length, promoCode: body.promoCode, isMember: !guest });

  // A retried checkout replaces this holder's earlier pending booking for these seats.
  await voidPending({ holder, showtimeId: showtime._id, seats: { $in: seatIds } }, 'replaced');

  const guestToken = guest ? randomToken(24) : null;
  const doc = {
    userId: guest ? null : actor.user._id,
    guestTokenHash: guestToken ? sha256(guestToken) : undefined,
    holder,
    showtimeId: showtime._id,
    movieId: showtime.movieId,
    theaterId: showtime.theaterId,
    seats: seatIds,
    ticketPrice: price.ticketPrice,
    subtotal: price.subtotal,
    convenienceFee: price.convenienceFee,
    discount: price.discount,
    promoCode: price.promoCode,
    totalAmount: price.totalAmount,
    customerName: body.customerDetails.name,
    customerEmail: body.customerDetails.email,
    customerPhone: body.customerDetails.phone,
    paymentMethod: 'stripe', // the client's label is ignored; Stripe Checkout handles payment
    status: 'pending',
    expiresAt: holdUntil,
  };

  let booking;
  for (let attempt = 0; !booking; attempt++) {
    try {
      booking = await Booking.create({ ...doc, confirmationCode: confirmationCode() });
    } catch (err) {
      if (err.code === 11000 && err.keyPattern && err.keyPattern.confirmationCode && attempt < 5) continue;
      throw err;
    }
  }
  const out = (await populate(Booking.findById(booking._id))).toJSON();
  out.convenienceFeePercent = config.convenienceFeePercent;
  if (guestToken) out.guestToken = guestToken;
  return out;
}

/**
 * Marks matching pending bookings cancelled and closes their Stripe Checkout
 * sessions so they can't be paid any more. If a customer pays one anyway in
 * the same instant, the webhook sees the cancelled booking and refunds it.
 */
async function voidPending(filter, reason) {
  const list = await Booking.find({ ...filter, status: 'pending' }).select('payment');
  if (!list.length) return 0;
  await Booking.updateMany(
    { _id: { $in: list.map((b) => b._id) }, status: 'pending' },
    { $set: { status: 'cancelled', cancelReason: reason, cancelledAt: new Date() } }
  );
  for (const b of list) {
    if (b.payment && b.payment.sessionId && b.payment.status === 'open') {
      const st = await payments.expireCheckoutSession(b.payment.sessionId);
      if (st === 'expired') await Booking.updateOne({ _id: b._id }, { $set: { 'payment.status': 'expired' } });
    }
  }
  return list.length;
}

function returnUrls(bookingId) {
  const base = config.frontendUrls[0];
  return {
    // {CHECKOUT_SESSION_ID} is filled in by Stripe.
    successUrl: `${base}/booking/return?booking=${bookingId}&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}/booking/return?booking=${bookingId}&cancelled=1`,
  };
}

/**
 * Starts (or resumes) Stripe Checkout for a pending booking.
 *
 * Seat hold vs. session lifetime: Stripe sessions must live at least 30
 * minutes, but seats are held for 5. Opening the payment page renews the hold
 * once, to a fresh 5 minutes. The session itself is created with a 31-minute
 * lifetime and closed early by the sweeper as soon as the hold ends. A payment
 * that still slips through after someone else took the seats is refunded.
 */
async function createCheckout(bookingId, actor) {
  const booking = await loadForActor(bookingId, actor, { allowAdmin: false });
  if (booking.status !== 'pending') throw ApiError.conflict(`This booking is ${booking.status}; it can't be paid.`);
  const now = new Date();
  if (!booking.expiresAt || booking.expiresAt <= now) {
    throw ApiError.conflict('Your seat hold has expired. Please select your seats again.');
  }

  // Resume an open session (e.g. after "Back" on the Stripe page) without renewing the hold.
  if (booking.payment && booking.payment.sessionId && booking.payment.status === 'open' && booking.payment.sessionUrl) {
    return { url: booking.payment.sessionUrl, sessionId: booking.payment.sessionId, holdExpiresAt: booking.expiresAt, bookingId: booking._id };
  }

  payments.assertConfigured(); // 503 with the missing setting, before touching the seats
  const showtime = await bookableShowtime(booking.showtimeId);
  // Renew the hold to a full 5 minutes for the payment step (fails with 409 if the seats were lost).
  const { lockedUntil } = await seats.lockSeats(showtime._id, booking.seats, booking.holder);
  const movie = await Movie.findById(booking.movieId).select('title');

  const sessionExpiresAt = new Date(now.getTime() + config.checkoutSessionMinutes * 60 * 1000);
  const session = await payments.createCheckoutSession({
    booking,
    movieTitle: movie ? movie.title : 'Movie tickets',
    ...returnUrls(booking._id),
    expiresAt: sessionExpiresAt,
  });

  // Only one session per booking: if two requests raced, the loser closes its own.
  const saved = await Booking.findOneAndUpdate(
    { _id: booking._id, status: 'pending', 'payment.sessionId': { $exists: false } },
    {
      $set: {
        expiresAt: lockedUntil,
        payment: {
          provider: 'stripe',
          sessionId: session.id,
          sessionUrl: session.url,
          sessionExpiresAt,
          status: 'open',
          amount: booking.totalAmount * 100,
          currency: 'inr',
        },
      },
    },
    { returnDocument: 'after' }
  );
  if (!saved) {
    await payments.expireCheckoutSession(session.id);
    const current = await Booking.findById(booking._id);
    if (current.status === 'pending' && current.payment && current.payment.status === 'open') {
      return { url: current.payment.sessionUrl, sessionId: current.payment.sessionId, holdExpiresAt: current.expiresAt, bookingId: current._id };
    }
    throw ApiError.conflict('This booking can no longer be paid. Please select your seats again.');
  }
  return { url: session.url, sessionId: session.id, holdExpiresAt: lockedUntil, bookingId: saved._id };
}

async function refundAndRecord(booking, reason) {
  const result = await payments.refundPayment(booking.payment.paymentIntentId, booking.payment.amount, {
    bookingId: String(booking._id),
    reason,
  });
  booking.refund = { status: result.status, refundId: result.refundId, amount: booking.payment.amount, reason, error: result.error };
  await booking.save();
  log.info({ booking: booking.confirmationCode, reason, refund: result.status }, 'refund requested');
  return result;
}

async function notifyConfirmed(booking) {
  try {
    const s = await Settings.getSingleton();
    if (!s.featureToggles.automaticEmails || !s.notificationSettings.bookingConfirmations) return;
    const [movie, theater, showtime] = await Promise.all([
      Movie.findById(booking.movieId), Theater.findById(booking.theaterId), Showtime.findById(booking.showtimeId),
    ]);
    await email.sendBookingConfirmation(booking, { movie, theater, showtime, footer: s.emailSettings.emailFooter });
  } catch (err) {
    bookingLog.warn({ booking: booking.confirmationCode, err }, 'confirmation email not sent');
  }
}

/** Frees seats still locked for a booking, unless a newer pending booking of the same holder uses them. */
async function releaseHeldSeats(booking) {
  const newer = await Booking.exists({
    _id: { $ne: booking._id }, holder: booking.holder, showtimeId: booking.showtimeId, status: 'pending', seats: { $in: booking.seats },
  });
  if (newer) return [];
  return seats.releaseSeats(booking.showtimeId, booking.seats, booking.holder).catch(() => []);
}

const paymentIntentIdOf = (session) =>
  typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent && session.payment_intent.id;

/**
 * checkout.session.completed with payment_status "paid". Confirms the booking
 * only if the session is this booking's current session and Stripe reports a
 * completed payment of exactly the booking's amount in INR. Then books the
 * seats atomically; if they were lost, cancels and refunds instead.
 */
async function onSessionPaid(session) {
  const bookingId = (session.metadata && session.metadata.bookingId) || session.client_reference_id;
  if (!bookingId || !mongoose.isValidObjectId(bookingId)) return 'ignored_not_flimflex'; // another app on the same Stripe account
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    log.error({ session: session.id, bookingId }, 'paid session names an unknown booking; not refunded automatically');
    return 'ignored_unknown_booking';
  }
  const paymentIntentId = paymentIntentIdOf(session);
  const amountPaise = booking.totalAmount * 100;

  if (!booking.payment || booking.payment.sessionId !== session.id) {
    // A session we created but replaced (e.g. a lost race whose close failed). Never keep that money.
    if (paymentIntentId && (!booking.payment || booking.payment.paymentIntentId !== paymentIntentId)) {
      const r = await payments.refundPayment(paymentIntentId, session.amount_total, { bookingId: String(booking._id), reason: 'superseded_session' });
      log.warn({ session: session.id, booking: booking.confirmationCode, refund: r.status }, 'paid session is not the booking\'s current session; refunded');
      return 'refunded_superseded_session';
    }
    return 'ignored_stale_session';
  }

  const problems = [];
  if (session.mode !== 'payment') problems.push('mode');
  if (session.status !== 'complete' || session.payment_status !== 'paid') problems.push('not_paid');
  if (session.currency !== 'inr') problems.push('currency');
  if (session.amount_total !== amountPaise) problems.push('amount');
  if (!paymentIntentId) problems.push('payment_intent');
  if (problems.includes('not_paid') || problems.includes('payment_intent')) return 'ignored_unpaid';

  // Claim the booking for this payment: concurrent or repeated events can't both proceed.
  // There are no multi-document transactions (see README, "Data consistency"), so a run
  // that stopped after the claim (crash, lost DB connection) leaves the claim in place;
  // the next delivery of the event resumes it below.
  let claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, 'payment.sessionId': session.id, 'payment.paymentIntentId': { $exists: false } },
    {
      $set: {
        'payment.paymentIntentId': paymentIntentId,
        'payment.status': 'paid',
        'payment.paidAt': new Date(),
        'payment.amount': session.amount_total,
        'payment.currency': session.currency,
      },
    },
    { returnDocument: 'after' }
  );
  if (!claimed) {
    claimed = await unfinishedClaim(booking._id, session.id, paymentIntentId);
    if (!claimed) return 'already_processed';
    log.warn({ booking: claimed.confirmationCode, session: session.id }, 'resuming an unfinished confirmation');
  }

  const fail = async (reason) => {
    if (claimed.status !== 'cancelled') {
      claimed.status = 'cancelled';
      claimed.cancelReason = reason;
      claimed.cancelledAt = new Date();
    }
    claimed.expiresAt = undefined;
    await claimed.save();
    await releaseHeldSeats(claimed);
    await refundAndRecord(claimed, reason);
    return `refunded_${reason}`;
  };

  if (problems.length) {
    log.error({ session: session.id, booking: claimed.confirmationCode, problems }, 'paid session failed verification');
    return fail('payment_mismatch');
  }
  if (claimed.status === 'cancelled') return fail(claimed.cancelReason || 'booking_cancelled_before_payment');

  const booked = await seats.bookSeats(claimed);
  if (!booked) return fail('seat_conflict');

  // Conditional, so two deliveries resuming at once confirm (and email) only once.
  const confirmed = await Booking.findOneAndUpdate(
    { _id: claimed._id, status: { $in: ['pending', 'expired'] } },
    { $set: { status: 'confirmed', confirmedAt: new Date(), cancelReason: null }, $unset: { expiresAt: '' } },
    { returnDocument: 'after' }
  );
  if (!confirmed) return 'already_processed';
  notifyConfirmed(confirmed); // not awaited
  return 'confirmed';
}

/**
 * A booking this same payment already claimed, whose processing did not finish: still
 * pending (seats maybe booked, not confirmed), or cancelled without a recorded refund.
 * Every later step is idempotent (seat booking checks the booking id, refunds use an
 * idempotency key), so running them again is safe.
 */
async function unfinishedClaim(bookingId, sessionId, paymentIntentId) {
  const prior = await Booking.findOne({ _id: bookingId, 'payment.sessionId': sessionId, 'payment.paymentIntentId': paymentIntentId });
  if (!prior) return null;
  const pending = prior.status === 'pending' || prior.status === 'expired';
  const refundMissing = prior.status === 'cancelled' && !(prior.refund && prior.refund.status);
  return pending || refundMissing ? prior : null;
}

/** checkout.session.expired: the customer never paid; free the booking's seats. */
async function onSessionClosed(session) {
  const booking = await Booking.findOne({ 'payment.sessionId': session.id });
  if (!booking) return 'ignored_unknown_session';
  if (booking.payment.paymentIntentId) return 'ignored_already_paid';
  await Booking.updateOne({ _id: booking._id }, { $set: { 'payment.status': 'expired' } });
  if (booking.status === 'pending' || booking.status === 'expired') {
    await Booking.updateOne(
      { _id: booking._id, status: { $in: ['pending', 'expired'] }, 'payment.paymentIntentId': { $exists: false } },
      { $set: { status: 'expired', cancelReason: booking.cancelReason || 'payment_not_completed' } }
    );
    await releaseHeldSeats(booking);
  }
  return 'expired';
}

/** refund.created / refund.updated / refund.failed: keep the booking's refund status current. */
async function onRefundUpdated(refund) {
  const filter = refund.metadata && mongoose.isValidObjectId(refund.metadata.bookingId)
    ? { _id: refund.metadata.bookingId }
    : { 'refund.refundId': refund.id };
  const booking = await Booking.findOne(filter);
  if (!booking || !booking.refund || (booking.refund.refundId && booking.refund.refundId !== refund.id)) return 'ignored';
  booking.refund.refundId = refund.id;
  booking.refund.status = payments.mapRefundStatus(refund.status);
  booking.refund.error = refund.status === 'failed' ? refund.failure_reason || 'failed' : undefined;
  await booking.save();
  return `refund_${booking.refund.status}`;
}

async function dispatchStripeEvent(event) {
  const obj = event.data && event.data.object;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return obj.payment_status === 'paid' ? onSessionPaid(obj) : 'awaiting_payment';
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed':
      return onSessionClosed(obj);
    case 'refund.created':
    case 'refund.updated':
    case 'refund.failed':
      return onRefundUpdated(obj);
    default:
      return 'ignored_event_type';
  }
}

/**
 * Handles one verified Stripe event exactly once. The event id is recorded
 * first; a repeat delivery finds the record and does nothing. If handling
 * fails, the record is removed and the error returned, so Stripe retries.
 */
async function handleStripeEvent(event) {
  if (event.livemode) {
    log.warn({ event: event.id }, 'ignored a live-mode event: this server accepts test mode only');
    return { outcome: 'ignored_livemode' };
  }
  try {
    await WebhookEvent.create({ _id: event.id, type: event.type });
  } catch (err) {
    if (err.code !== 11000) throw err;
    // A record still "processing" long after it started belongs to a run that died
    // (process crash); take it over atomically. A recent one is a run still in flight.
    const takenOver = await WebhookEvent.findOneAndUpdate(
      { _id: event.id, status: 'processing', updatedAt: { $lt: new Date(Date.now() - WEBHOOK_LEASE_MS) } },
      { $set: { type: event.type } },
      { timestamps: true }
    );
    if (!takenOver) return { outcome: 'duplicate', duplicate: true };
    log.warn({ event: event.id }, 'event left unfinished by an earlier run; processing it again');
  }
  try {
    const outcome = await dispatchStripeEvent(event);
    await WebhookEvent.updateOne({ _id: event.id }, { $set: { status: 'done', outcome } });
    return { outcome };
  } catch (err) {
    await WebhookEvent.deleteOne({ _id: event.id }).catch(() => {});
    throw err;
  }
}

/**
 * Ends pending bookings whose seat hold ran out: closes their Stripe session
 * first, so it can't be paid later. A session that turns out to be paid is
 * left for the webhook, which confirms it if the seats are still free and
 * refunds it otherwise.
 */
async function expireStaleCheckouts(now = new Date()) {
  const stale = await Booking.find({
    status: 'pending',
    expiresAt: { $lte: now },
    'payment.awaitingWebhookSince': { $exists: false }, // already reported: the webhook decides
  }).select('payment expiresAt confirmationCode');
  for (const b of stale) {
    let paymentStatus = b.payment && b.payment.status;
    if (b.payment && b.payment.sessionId && b.payment.status === 'open') {
      const st = await payments.expireCheckoutSession(b.payment.sessionId);
      if (st === 'complete') {
        // Paid, but only the signed webhook may confirm it. Say so once, loudly: locally
        // this almost always means `stripe listen` is not running.
        await Booking.updateOne({ _id: b._id }, { $set: { 'payment.awaitingWebhookSince': now } });
        log.warn(
          { booking: b.confirmationCode, session: b.payment.sessionId },
          `booking ${b.confirmationCode} was paid on Stripe (session ${b.payment.sessionId}) but no webhook has confirmed it. ` +
            'Is `stripe listen` running (locally) or the webhook endpoint reachable (deployed)? Once it is, replay the ' +
            'checkout.session.completed event with `stripe events resend <evt_id>` (Stripe dashboard > Developers > Events) and the booking is confirmed or refunded.'
        );
        continue;
      }
      const stripeClosedItAnyway = b.payment.sessionExpiresAt && b.payment.sessionExpiresAt <= now;
      if (st !== 'expired' && !stripeClosedItAnyway) continue; // Stripe unreachable: try again next sweep
      paymentStatus = 'expired';
    }
    await Booking.updateOne(
      { _id: b._id, status: 'pending', 'payment.paymentIntentId': { $exists: false } },
      { $set: { status: 'expired', cancelReason: 'seat_hold_expired', ...(paymentStatus ? { 'payment.status': paymentStatus } : {}) } }
    );
  }
}

/** Periodic housekeeping: expired seat locks, then expired checkouts. */
async function sweep() {
  await seats.sweepExpired();
  await expireStaleCheckouts();
}

async function cancelPending(bookingId, actor) {
  const booking = await loadForActor(bookingId, actor, { allowAdmin: false });
  if (booking.status === 'confirmed') throw ApiError.conflict('This booking is confirmed. Use cancel instead.');
  if (booking.status === 'pending' || booking.status === 'expired') {
    await Booking.updateOne(
      { _id: booking._id, status: { $in: ['pending', 'expired'] } },
      { $set: { status: 'cancelled', cancelReason: 'payment_cancelled', cancelledAt: new Date() } }
    );
    if (booking.payment && booking.payment.sessionId && booking.payment.status === 'open') {
      const st = await payments.expireCheckoutSession(booking.payment.sessionId);
      if (st === 'expired') await Booking.updateOne({ _id: booking._id }, { $set: { 'payment.status': 'expired' } });
    }
  }
  const released = await releaseHeldSeats(booking);
  return {
    message: 'Booking cancelled and seats released. If a payment had already gone through, it is refunded automatically.',
    released,
    booking: (await populate(Booking.findById(booking._id))).toJSON(),
  };
}

/** Cancels a confirmed booking: frees the seats and requests a full refund. */
async function cancelConfirmedBooking(booking, reason) {
  // Conditional update: a booking can only be cancelled (and refunded) once.
  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, status: 'confirmed' },
    { $set: { status: 'cancelled', cancelReason: reason, cancelledAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!claimed) throw ApiError.conflict('This booking is no longer confirmed.');
  await seats.unbookSeats(claimed);
  const refund = await refundAndRecord(claimed, reason);
  const movie = await Movie.findById(claimed.movieId).select('title');
  email.sendCancellation(claimed, { movie: movie || { title: 'your movie' }, refunded: refund.status !== 'failed' });
  return claimed;
}

async function cancel(bookingId, actor) {
  const booking = await loadForActor(bookingId, actor);
  if (booking.status !== 'confirmed') {
    throw ApiError.conflict(booking.status === 'pending' ? 'This booking is not paid yet. Use cancel-pending instead.' : `This booking is already ${booking.status}.`);
  }
  const showtime = await Showtime.findById(booking.showtimeId).select('startsAt');
  const cutoff = config.cancellationCutoffHours * 3600 * 1000;
  if (!showtime || showtime.startsAt.getTime() - Date.now() < cutoff) {
    throw ApiError.conflict(`Bookings can only be cancelled up to ${config.cancellationCutoffHours} hours before the show.`);
  }
  const cancelled = await cancelConfirmedBooking(booking, 'customer_cancelled');
  const out = (await populate(Booking.findById(cancelled._id))).toJSON();
  const refundFailed = out.refund && out.refund.status === 'failed';
  return {
    message: refundFailed
      ? 'Booking cancelled, but the refund could not be requested automatically. Our team has been notified and will refund you manually.'
      : 'Booking cancelled. A full refund has been requested and usually arrives in 5-10 working days.',
    booking: out,
  };
}

/** When an admin cancels a showtime: refund every confirmed booking, void pending ones. */
async function cancelAllForShowtime(showtimeId) {
  const confirmed = await Booking.find({ showtimeId, status: 'confirmed' });
  for (const b of confirmed) {
    try {
      await cancelConfirmedBooking(b, 'showtime_cancelled');
    } catch (err) {
      bookingLog.error({ booking: b.confirmationCode, err }, 'could not cancel a booking of a cancelled showtime');
    }
  }
  await voidPending({ showtimeId }, 'showtime_cancelled');
  await Showtime.updateOne({ _id: showtimeId }, { $set: { seats: {}, hasLocks: false } });
  return confirmed.length;
}

/** A user's paid bookings: confirmed ones, and cancelled ones that were paid (and refunded). */
function paidBookingsFilter(user) {
  return {
    userId: user._id,
    $or: [{ status: 'confirmed' }, { status: 'cancelled', 'payment.paymentIntentId': { $exists: true } }],
  };
}

/** The (not yet executed) query for a user's paid bookings, newest first. */
function listForUserQuery(user) {
  return populate(Booking.find(paidBookingsFilter(user)).sort({ createdAt: -1, _id: -1 }));
}

/** Booking by confirmation code. Strangers with the code see contact details masked. */
async function byConfirmationCode(code, actor) {
  const booking = await populate(Booking.findOne({ confirmationCode: code }));
  if (!booking) throw ApiError.notFound('Booking not found');
  const out = booking.toJSON();
  const u = actor.user;
  const privileged = u && (u.role === 'admin' || (booking.userId && String(booking.userId) === String(u._id)));
  if (!privileged) {
    out.customerEmail = maskEmail(out.customerEmail);
    out.customerPhone = maskPhone(out.customerPhone);
    delete out.payment;
    delete out.refund;
    delete out.userId;
  }
  return out;
}

module.exports = {
  holderFor,
  populate,
  loadForActor,
  quote,
  createPending,
  createCheckout,
  handleStripeEvent,
  voidPending,
  sweep,
  expireStaleCheckouts,
  cancelPending,
  cancel,
  cancelAllForShowtime,
  paidBookingsFilter,
  listForUserQuery,
  byConfirmationCode,
  assertOnlineBookingOpen,
};
