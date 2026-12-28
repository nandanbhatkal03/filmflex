const mongoose = require('mongoose');

/**
 * Seat state lives in `seats`, a map keyed by seat id ("A1"). A seat that is
 * not in the map is available. Keeping every seat of a showtime in one
 * document lets a single conditional update lock or book several seats
 * atomically (see services/seatService.js), with no transactions needed.
 */
const seatStateSchema = new mongoose.Schema(
  {
    state: { type: String, enum: ['locked', 'booked'], required: true },
    holder: { type: String, required: true }, // user id, or "guest:<holdTokenHash>"
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
    expiresAt: { type: Date }, // locks only
  },
  { _id: false }
);

const showtimeSchema = new mongoose.Schema(
  {
    movieId: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    theaterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theater', required: true },
    screen: { type: String, required: true }, // "1", "2", ...
    date: { type: String, required: true }, // "YYYY-MM-DD", IST
    time: { type: String, required: true }, // "6:00 PM", IST
    startsAt: { type: Date, required: true },
    endsAt: { type: Date }, // startsAt + movie runtime; set when created, filled in later for older records
    price: { type: Number, required: true, min: 0 },
    totalSeats: { type: Number, required: true, min: 1, max: 2600 },
    seatsPerRow: { type: Number, required: true, min: 1 },
    bookedCount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['scheduled', 'ongoing', 'completed', 'cancelled'],
      default: 'scheduled',
    },
    seats: { type: Map, of: seatStateSchema, default: () => new Map() },
    hasLocks: { type: Boolean, default: false }, // lets the lock sweeper skip idle showtimes
    autoScheduled: { type: Boolean, default: false }, // created by services/scheduleService.js
  },
  { timestamps: true }
);

showtimeSchema.index({ theaterId: 1, screen: 1, date: 1 });
showtimeSchema.index({ movieId: 1, startsAt: 1 });
showtimeSchema.index({ date: 1, status: 1 });
showtimeSchema.index({ hasLocks: 1 });
showtimeSchema.index({ status: 1, startsAt: 1 });

showtimeSchema.virtual('availableSeats').get(function availableSeats() {
  // Left out when the query did not load totalSeats (e.g. a booking's populated showtime),
  // instead of sending NaN, which JSON turns into null.
  if (typeof this.totalSeats !== 'number') return undefined;
  return Math.max(0, this.totalSeats - (this.bookedCount || 0));
});

showtimeSchema.set('toJSON', {
  virtuals: true,
  transform(_doc, ret) {
    delete ret.seats;
    delete ret.hasLocks;
    delete ret.id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Showtime', showtimeSchema);
