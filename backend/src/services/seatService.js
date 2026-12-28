const Showtime = require('../models/Showtime');
const ApiError = require('../utils/ApiError');
const { config } = require('../config/env');
const socket = require('./socketService');
const log = require('../utils/logger').forArea('socket');

/**
 * All seat state changes go through this file. Each change is ONE conditional
 * update on the showtime document: the filter requires every requested seat to
 * be in the right state, and MongoDB applies the filter and the update
 * atomically. Two users can never both win the same seat.
 */

const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SEAT_ID_RE = /^[A-Z][1-9]\d{0,2}$/;

function seatsPerRowFor(totalSeats) {
  return Math.max(10, Math.ceil(totalSeats / ROW_LETTERS.length));
}

/** All seat ids of a showtime in display order: A1..A10, B1.. */
function allSeatIds(totalSeats, seatsPerRow) {
  const ids = [];
  for (let i = 0; i < totalSeats; i++) {
    ids.push(`${ROW_LETTERS[Math.floor(i / seatsPerRow)]}${(i % seatsPerRow) + 1}`);
  }
  return ids;
}

function isValidSeat(showtime, seatId) {
  if (!SEAT_ID_RE.test(seatId)) return false;
  const row = ROW_LETTERS.indexOf(seatId[0]);
  const num = parseInt(seatId.slice(1), 10);
  return num <= showtime.seatsPerRow && row * showtime.seatsPerRow + num <= showtime.totalSeats;
}

const path = (seatId) => `seats.${seatId}`;

/** Mongo filter: the seat is free (absent or an expired lock) or locked by `holder`. */
function seatFreeOrMine(seatId, holder, now) {
  const p = path(seatId);
  return {
    $or: [
      { [p]: { $exists: false } },
      { [`${p}.state`]: 'locked', [`${p}.expiresAt`]: { $lte: now } },
      { [`${p}.state`]: 'locked', [`${p}.holder`]: holder },
    ],
  };
}

function seatStatusFor(entry, holder, now) {
  if (!entry) return 'available';
  if (entry.state === 'booked') return 'reserved';
  if (entry.expiresAt && entry.expiresAt <= now) return 'available';
  return entry.holder === holder ? 'mine' : 'locked';
}

/** Throws unless the showtime can currently be booked. */
function assertBookable(showtime, now = new Date()) {
  if (showtime.status === 'cancelled') throw ApiError.conflict('This showtime has been cancelled.');
  if (showtime.startsAt <= now) throw ApiError.conflict('This showtime has already started.');
}

function validateSeatList(showtime, seats) {
  const unique = [...new Set(seats.map((s) => String(s).trim().toUpperCase()))];
  const invalid = unique.filter((s) => !isValidSeat(showtime, s));
  if (invalid.length) throw ApiError.badRequest(`Unknown seats for this showtime: ${invalid.join(', ')}`, { invalidSeats: invalid });
  return unique;
}

/** Seat layout as the frontend expects: { A: { "1": { id, status } } }. */
function buildLayout(showtime, holder) {
  const now = new Date();
  const seats = showtime.seats || new Map();
  const layout = {};
  let mineUntil = null;
  for (const id of allSeatIds(showtime.totalSeats, showtime.seatsPerRow)) {
    const entry = seats.get(id);
    let status = seatStatusFor(entry, holder, now);
    const cell = { id, status };
    if (status === 'mine') {
      cell.status = 'available';
      cell.lockedByYou = true;
      if (!mineUntil || entry.expiresAt < mineUntil) mineUntil = entry.expiresAt;
    }
    const row = id[0];
    (layout[row] ||= {})[id.slice(1)] = cell;
  }
  return { seatLayout: layout, lockExpiresAt: mineUntil };
}

/**
 * Locks seats for `holder` for SEAT_LOCK_MINUTES, all or nothing.
 * Re-locking your own seats extends them. Throws 409 with unavailableSeats.
 */
async function lockSeats(showtimeId, rawSeats, holder) {
  const showtime = await Showtime.findById(showtimeId);
  if (!showtime) throw ApiError.notFound('Showtime not found');
  assertBookable(showtime);
  const seats = validateSeatList(showtime, rawSeats);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.seatLockMinutes * 60 * 1000);
  const filter = {
    _id: showtime._id,
    status: { $ne: 'cancelled' },
    startsAt: { $gt: now },
    $and: seats.map((s) => seatFreeOrMine(s, holder, now)),
  };
  const set = { hasLocks: true };
  for (const s of seats) set[path(s)] = { state: 'locked', holder, expiresAt };

  const result = await Showtime.collection.updateOne(filter, { $set: set });
  if (result.matchedCount === 1) {
    socket.seatsLocked(showtime._id, seats);
    return { seats, lockedUntil: expiresAt };
  }

  // Lost the race (or seats were already taken): report exactly which seats.
  const fresh = await Showtime.findById(showtime._id);
  const unavailable = seats.filter((s) => {
    const st = seatStatusFor(fresh.seats.get(s), holder, new Date());
    return st === 'locked' || st === 'reserved';
  });
  throw ApiError.conflict(
    unavailable.length
      ? `Seats ${unavailable.join(', ')} are no longer available.`
      : 'Those seats could not be locked. Please try again.',
    { unavailableSeats: unavailable }
  );
}

/** Releases seats still locked by `holder`. Returns the seat ids released. */
async function releaseSeats(showtimeId, rawSeats, holder) {
  const showtime = await Showtime.findById(showtimeId);
  if (!showtime) throw ApiError.notFound('Showtime not found');
  const seats = validateSeatList(showtime, rawSeats);
  const released = [];
  for (const s of seats) {
    const r = await Showtime.collection.updateOne(
      { _id: showtime._id, [`${path(s)}.state`]: 'locked', [`${path(s)}.holder`]: holder },
      { $unset: { [path(s)]: '' } }
    );
    if (r.modifiedCount) released.push(s);
  }
  socket.seatsUnlocked(showtime._id, released);
  return released;
}

/** Earliest expiry among `holder`'s locks on these seats, or null if any seat isn't locked by them. */
async function holderLockExpiry(showtimeId, seats, holder) {
  const showtime = await Showtime.findById(showtimeId);
  if (!showtime) throw ApiError.notFound('Showtime not found');
  const now = new Date();
  let earliest = null;
  for (const s of seats) {
    const e = showtime.seats.get(s);
    if (!e || e.state !== 'locked' || e.holder !== holder || e.expiresAt <= now) return null;
    if (!earliest || e.expiresAt < earliest) earliest = e.expiresAt;
  }
  return earliest;
}

/**
 * Turns the booking's seats into booked seats, atomically. Succeeds if every
 * seat is locked by the booking's holder, or is free again (lock expired and
 * nobody took it). Returns false if anyone else holds or booked a seat.
 */
async function bookSeats(booking) {
  const now = new Date();
  const set = {};
  for (const s of booking.seats) {
    set[path(s)] = { state: 'booked', holder: booking.holder, bookingId: booking._id };
  }
  const r = await Showtime.collection.updateOne(
    { _id: booking.showtimeId, $and: booking.seats.map((s) => seatFreeOrMine(s, booking.holder, now)) },
    { $set: set, $inc: { bookedCount: booking.seats.length } }
  );
  if (r.matchedCount === 1) {
    socket.seatsBooked(booking.showtimeId, booking.seats);
    await broadcastCounts(booking.showtimeId, 'booking_confirmed');
    return true;
  }
  // Idempotent: a confirmation resumed after a crash finds the seats already booked by
  // this booking. That is success, and bookedCount must not be counted twice.
  const alreadyMine = await Showtime.collection.countDocuments({
    _id: booking.showtimeId,
    $and: booking.seats.map((s) => ({ [`${path(s)}.state`]: 'booked', [`${path(s)}.bookingId`]: booking._id })),
  });
  return alreadyMine === 1;
}

/** Frees the seats of a confirmed booking (on cancellation). */
async function unbookSeats(booking) {
  const unset = {};
  for (const s of booking.seats) unset[path(s)] = '';
  const r = await Showtime.collection.updateOne(
    {
      _id: booking.showtimeId,
      $and: booking.seats.map((s) => ({ [`${path(s)}.state`]: 'booked', [`${path(s)}.bookingId`]: booking._id })),
    },
    { $unset: unset, $inc: { bookedCount: -booking.seats.length } }
  );
  if (r.modifiedCount) {
    socket.seatsUnlocked(booking.showtimeId, booking.seats);
    await broadcastCounts(booking.showtimeId, 'booking_cancelled');
  }
  return r.modifiedCount === 1;
}

/** Tells every client the showtime's new seat count, and admins that the figures changed. */
async function broadcastCounts(showtimeId, reason) {
  try {
    const st = await Showtime.findById(showtimeId).select('totalSeats bookedCount');
    socket.availability(st);
    socket.adminStatsChanged(reason, showtimeId);
  } catch (err) {
    log.error({ err, showtime: String(showtimeId) }, 'seat count broadcast failed'); // never fail a booking over a notification
  }
}

/** Seats of `seats` booked by `holder` (used by the reserve-seats check). */
async function seatsBookedBy(showtimeId, seats, holder) {
  const showtime = await Showtime.findById(showtimeId);
  if (!showtime) throw ApiError.notFound('Showtime not found');
  const ids = validateSeatList(showtime, seats);
  return ids.filter((s) => {
    const e = showtime.seats.get(s);
    return e && e.state === 'booked' && e.holder === holder;
  });
}

/**
 * Removes expired locks and broadcasts them. Runs every SWEEP_INTERVAL_MS (via
 * bookingService.sweep); reads already treat expired locks as free, so this is
 * housekeeping, not a correctness requirement.
 */
async function sweepExpired() {
  const now = new Date();
  const showtimes = await Showtime.find({ hasLocks: true }).select('seats');
  for (const st of showtimes) {
    const expired = [];
    let stillLocked = false;
    for (const [id, e] of st.seats) {
      if (e.state !== 'locked') continue;
      if (e.expiresAt <= now) expired.push(id);
      else stillLocked = true;
    }
    const freed = [];
    for (const id of expired) {
      const r = await Showtime.collection.updateOne(
        { _id: st._id, [`${path(id)}.state`]: 'locked', [`${path(id)}.expiresAt`]: { $lte: now } },
        { $unset: { [path(id)]: '' } }
      );
      if (r.modifiedCount) freed.push(id);
    }
    if (!stillLocked) {
      await Showtime.collection.updateOne(
        { _id: st._id, hasLocks: true },
        { $set: { hasLocks: false } }
      );
    }
    socket.seatsUnlocked(st._id, freed);
  }
  // Pending bookings whose hold ran out are ended by bookingService.expireStaleCheckouts,
  // which also closes their Stripe Checkout session.
}

module.exports = {
  ROW_LETTERS,
  seatsPerRowFor,
  allSeatIds,
  isValidSeat,
  validateSeatList,
  assertBookable,
  buildLayout,
  lockSeats,
  releaseSeats,
  holderLockExpiry,
  bookSeats,
  unbookSeats,
  seatsBookedBy,
  sweepExpired,
};
