const Showtime = require('../models/Showtime');
const ApiError = require('../utils/ApiError');
const seats = require('../services/seatService');
const bookingService = require('../services/bookingService');
const { randomToken } = require('../utils/tokens');

/** Holder for seat operations: the user, or a guest's holdToken. */
function actorFrom(req, { allowNewGuest = false } = {}) {
  if (req.user) return { user: req.user };
  const holdToken = req.body && req.body.holdToken;
  if (holdToken) return { holdToken };
  if (allowNewGuest) return { holdToken: randomToken(24), isNewGuest: true };
  throw ApiError.unauthorized('Not authorized, no token');
}

async function getSeatLayout(req, res) {
  const st = await Showtime.findById(req.params.id);
  if (!st) throw ApiError.notFound('Showtime not found');
  const holder = req.user ? String(req.user._id) : null;
  const { seatLayout, lockExpiresAt } = seats.buildLayout(st, holder);
  res.json({
    showtimeId: st._id,
    seatLayout,
    price: st.price,
    availableSeats: st.availableSeats,
    totalSeats: st.totalSeats,
    seatsPerRow: st.seatsPerRow,
    lockExpiresAt,
    bookable: st.status !== 'cancelled' && st.startsAt > new Date(),
  });
}

async function lockSeats(req, res) {
  const actor = actorFrom(req, { allowNewGuest: true });
  await bookingService.assertOnlineBookingOpen({ guest: !actor.user });
  const result = await seats.lockSeats(req.params.id, req.body.seats, bookingService.holderFor(actor));
  const body = { message: 'Seats locked', seats: result.seats, lockedUntil: result.lockedUntil };
  if (!actor.user) body.holdToken = actor.holdToken; // guests must send this back
  res.json(body);
}

async function releaseSeats(req, res) {
  const actor = actorFrom(req);
  const holder = bookingService.holderFor(actor);
  const released = await seats.releaseSeats(req.params.id, req.body.seats, holder);
  // Pending bookings for released seats can no longer be paid.
  const Booking = require('../models/Booking');
  await Booking.updateMany(
    { holder, showtimeId: req.params.id, status: 'pending', seats: { $in: released } },
    { $set: { status: 'cancelled', cancelReason: 'seats_released', cancelledAt: new Date() } }
  );
  res.json({ message: 'Seats released', released });
}

/**
 * Seats are booked only by a verified payment (PUT /bookings/:id/confirm).
 * This endpoint just confirms that the caller already owns those seats.
 */
async function reserveSeats(req, res) {
  const holder = String(req.user._id);
  const mine = await seats.seatsBookedBy(req.params.id, req.body.seats, holder);
  const requested = [...new Set(req.body.seats.map((s) => s.trim().toUpperCase()))];
  const missing = requested.filter((s) => !mine.includes(s));
  if (missing.length) {
    throw ApiError.conflict('Seats are reserved only after a verified payment.', { notReserved: missing });
  }
  res.json({ message: 'Seats are reserved', seats: mine });
}

module.exports = { getSeatLayout, lockSeats, releaseSeats, reserveSeats };
