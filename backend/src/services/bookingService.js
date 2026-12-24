const Booking = require('../models/Booking');
const Showtime = require('../models/Showtime');
const Theater = require('../models/Theater');
const Movie = require('../models/Movie');
const Settings = require('../models/Settings');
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
  await Booking.updateMany(
    { holder, showtimeId: showtime._id, status: 'pending', seats: { $in: seatIds } },
    { $set: { status: 'cancelled', cancelReason: 'replaced', cancelledAt: new Date() } }
  );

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
    paymentMethod: 'razorpay', // the client's label is ignored; Razorpay handles every method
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

async function createOrder(bookingId, actor) {
  const booking = await loadForActor(bookingId, actor, { allowAdmin: false });
  if (booking.status !== 'pending') throw ApiError.conflict(`This booking is ${booking.status}; it can't be paid.`);
  if (booking.expiresAt && booking.expiresAt <= new Date()) {
    throw ApiError.conflict('Your seat hold has expired. Please select your seats again.');
  }
  const amountPaise = booking.totalAmount * 100;
  if (!booking.payment || !booking.payment.orderId) {
    const order = await payments.createOrder({
      amountPaise,
      receipt: String(booking._id),
      notes: { bookingId: String(booking._id), confirmationCode: booking.confirmationCode },
    });
    // Only the first order is kept if two requests race.
    await Booking.updateOne(
      { _id: booking._id, 'payment.orderId': { $exists: false } },
      { $set: { 'payment.orderId': order.id, 'payment.amount': amountPaise, 'payment.status': 'created' } }
    );
  }
  const fresh = await Booking.findById(booking._id);
  return { id: fresh.payment.orderId, amount: amountPaise, currency: 'INR', keyId: payments.keyId(), bookingId: fresh._id };
}

const VERIFY_FAILED = 'Payment verification failed';

async function verifyPayment(booking, { paymentId, orderId, signature }) {
  if (!booking.payment || !booking.payment.orderId || orderId !== booking.payment.orderId) {
    throw ApiError.badRequest(VERIFY_FAILED, { reason: 'order_mismatch' });
  }
  if (!payments.verifySignature(orderId, paymentId, signature)) {
    throw ApiError.badRequest(VERIFY_FAILED, { reason: 'bad_signature' });
  }
  let payment = await payments.fetchPayment(paymentId);
  const amountPaise = booking.totalAmount * 100;
  if (!payment || payment.order_id !== orderId || Number(payment.amount) !== amountPaise || payment.currency !== 'INR') {
    throw ApiError.badRequest(VERIFY_FAILED, { reason: 'payment_mismatch' });
  }
  if (payment.status === 'authorized') payment = await payments.capturePayment(paymentId, amountPaise);
  if (payment.status !== 'captured') throw ApiError.badRequest(VERIFY_FAILED, { reason: `payment_${payment.status}` });
  return payment;
}

async function refundAndRecord(booking, reason) {
  const result = await payments.refundPayment(booking.payment.paymentId, booking.payment.amount, { reason, bookingId: String(booking._id) });
  booking.refund = { status: result.status, refundId: result.refundId, amount: booking.payment.amount, error: result.error };
  await booking.save();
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
    console.warn(`[email] confirmation for ${booking.confirmationCode} not sent: ${err.message}`);
  }
}

/**
 * Confirms a booking only after: the order is this booking's order, the
 * Razorpay signature is valid, and Razorpay reports a captured payment of
 * exactly the booking's amount. Then the seats are booked atomically.
 */
async function confirm(bookingId, actor, details) {
  let booking = await loadForActor(bookingId, actor, { allowAdmin: false });

  if (booking.status === 'confirmed') {
    if (booking.payment && booking.payment.paymentId === details.paymentId) {
      return (await populate(Booking.findById(booking._id))).toJSON();
    }
    throw ApiError.conflict('This booking is already confirmed.');
  }

  const payment = await verifyPayment(booking, details);

  // Claim the booking for this payment so concurrent confirms can't both proceed.
  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, status: { $in: ['pending', 'expired', 'cancelled'] }, 'payment.paymentId': { $exists: false } },
    { $set: { 'payment.paymentId': details.paymentId, 'payment.status': 'captured', 'payment.paidAt': new Date(), 'payment.amount': Number(payment.amount) } },
    { returnDocument: 'after' }
  );
  if (!claimed) {
    const again = await Booking.findById(booking._id);
    if (again.status === 'confirmed' && again.payment.paymentId === details.paymentId) {
      return (await populate(Booking.findById(booking._id))).toJSON();
    }
    throw ApiError.conflict('This booking is already being confirmed with another payment.');
  }
  booking = claimed;

  if (booking.status === 'cancelled') {
    await refundAndRecord(booking, 'booking_cancelled_before_payment');
    throw ApiError.conflict('This booking was cancelled before the payment arrived. A full refund has been requested.', {
      refund: booking.refund,
    });
  }

  const booked = await seats.bookSeats(booking);
  if (!booked) {
    booking.status = 'cancelled';
    booking.cancelReason = 'seat_conflict';
    booking.cancelledAt = new Date();
    await booking.save();
    await refundAndRecord(booking, 'seat_conflict');
    throw ApiError.conflict(
      'Your seat hold expired and another customer booked one of your seats while you were paying. A full refund has been requested.',
      { refund: booking.refund }
    );
  }

  booking.status = 'confirmed';
  booking.confirmedAt = new Date();
  booking.expiresAt = undefined;
  booking.cancelReason = null;
  await booking.save();
  notifyConfirmed(booking); // not awaited
  return (await populate(Booking.findById(booking._id))).toJSON();
}

async function cancelPending(bookingId, actor) {
  const booking = await loadForActor(bookingId, actor, { allowAdmin: false });
  if (booking.status === 'confirmed') throw ApiError.conflict('This booking is confirmed. Use cancel instead.');
  if (booking.status === 'pending' || booking.status === 'expired') {
    booking.status = 'cancelled';
    booking.cancelReason = 'payment_cancelled';
    booking.cancelledAt = new Date();
    await booking.save();
  }
  const released = await seats.releaseSeats(booking.showtimeId, booking.seats, booking.holder).catch(() => []);
  return { message: 'Booking cancelled and seats released.', released, booking: (await populate(Booking.findById(booking._id))).toJSON() };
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
      : 'Booking cancelled. A full refund has been requested and usually arrives in 5-7 working days.',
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
      console.error(`[booking] could not cancel ${b.confirmationCode} for cancelled showtime: ${err.message}`);
    }
  }
  await Booking.updateMany(
    { showtimeId, status: 'pending' },
    { $set: { status: 'cancelled', cancelReason: 'showtime_cancelled', cancelledAt: new Date() } }
  );
  await Showtime.updateOne({ _id: showtimeId }, { $set: { seats: {}, hasLocks: false } });
  return confirmed.length;
}

async function listForUser(user) {
  const list = await populate(Booking.find({ userId: user._id, status: { $ne: 'pending' } }).sort({ createdAt: -1 }));
  return list.filter((b) => !(b.status === 'cancelled' && b.cancelReason === 'replaced'));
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
  createOrder,
  confirm,
  cancelPending,
  cancel,
  cancelAllForShowtime,
  listForUser,
  byConfirmationCode,
  assertOnlineBookingOpen,
};
