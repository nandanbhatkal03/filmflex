/**
 * Keeps the schedule realistic without anyone re-running the seed:
 *
 *  - fillSchedule(): makes sure every active theater has shows for today and the
 *    next AUTO_SCHEDULE_DAYS - 1 days. A screen-day that already has any showtime
 *    (made by an admin, or generated earlier) is left exactly as it is, so admin
 *    scheduling always wins and nothing is generated twice.
 *  - updateStatuses(): scheduled -> ongoing when a show starts, ongoing ->
 *    completed when it ends, and upcoming movies become active on release day.
 *
 * server.js runs fillSchedule at start-up and every hour (which also rolls the
 * schedule forward after midnight), and updateStatuses with the 30-second sweeper.
 */
const Showtime = require('../models/Showtime');
const Movie = require('../models/Movie');
const Theater = require('../models/Theater');
const socket = require('./socketService');
const { config } = require('../config/env');
const { localDateString, addDays, toInstant, formatMinutes, dayOfWeek } = require('../utils/time');
const { seatsPerRowFor } = require('./seatService');

const FIRST_SHOW = 9 * 60; // 9:00 AM
const LAST_START = 22 * 60 + 45; // no show starts after 10:45 PM
const GAP_MINUTES = 20; // cleaning + ads between shows, rounded up to a quarter hour
const MAX_SHOWS_PER_SCREEN = 5;
const MAX_SEATS_PER_SCREEN = 260; // the seat map has rows A-Z
const DAILY_ROTATION = 5; // how far the line-up shifts from one day to the next

const roundUpTo = (n, step) => Math.ceil(n / step) * step;
const dayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);

/** Matinee 20% off, evening 20% on, weekends (Fri-Sun) ₹50 more; rounded to ₹10. */
function priceFor(basePrice, date, minutes) {
  let p = basePrice || 250;
  if (minutes < 12 * 60) p *= 0.8;
  else if (minutes >= 17 * 60) p *= 1.2;
  if ([0, 5, 6].includes(dayOfWeek(date))) p += 50;
  return Math.max(10, Math.round(p / 10) * 10);
}

/** Start times (minutes after midnight) for one screen-day of a movie. */
function slotsFor(durationMinutes, screen) {
  const step = roundUpTo(durationMinutes + GAP_MINUTES, 15);
  const slots = [];
  // Screens open a quarter hour apart so the lobby isn't flooded all at once.
  for (let t = FIRST_SHOW + ((screen - 1) % 4) * 15; t <= LAST_START && slots.length < MAX_SHOWS_PER_SCREEN; t += step) {
    slots.push(t);
  }
  return slots;
}

/** Movies that can be scheduled: active, best rated and newest first. */
async function schedulableMovies() {
  return Movie.find({ status: 'active' }).sort({ rating: -1, releaseDate: -1, title: 1 }).select('durationMinutes title');
}

/**
 * Creates the missing shows for [today, today + days). Returns the number created.
 * Each screen shows one movie per day; the line-up rotates so every active
 * movie gets screen time across the week.
 */
async function fillSchedule({ days = config.autoScheduleDays, now = new Date() } = {}) {
  if (!days || days < 1) return 0;
  const [movies, theaters] = await Promise.all([
    schedulableMovies(),
    Theater.find({ status: 'active' }).sort({ createdAt: 1, name: 1 }).select('screens totalSeats basePrice name'),
  ]);
  if (!movies.length || !theaters.length) return 0;

  const today = localDateString(now);
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  const taken = new Set(
    (
      await Showtime.aggregate([
        { $match: { date: { $in: dates }, theaterId: { $in: theaters.map((t) => t._id) } } },
        { $group: { _id: { t: '$theaterId', s: '$screen', d: '$date' } } },
      ])
    ).map((g) => `${g._id.t}|${g._id.s}|${g._id.d}`)
  );

  const docs = [];
  for (const date of dates) {
    // The day's free screens, across all theaters, take consecutive movies from the
    // list; the starting point moves each day, so every movie gets shows in the week.
    let slot = dayNumber(date) * DAILY_ROTATION;
    for (const theater of theaters) {
      const seats = Math.min(MAX_SEATS_PER_SCREEN, Math.max(20, Math.round(theater.totalSeats / theater.screens)));
      for (let screen = 1; screen <= theater.screens; screen++) {
        if (taken.has(`${theater._id}|${screen}|${date}`)) continue;
        const movie = movies[slot++ % movies.length];
        for (const minutes of slotsFor(movie.durationMinutes, screen)) {
          const time = formatMinutes(minutes);
          const startsAt = toInstant(date, time);
          if (startsAt <= now) continue; // never generate a show that has already started
          docs.push({
            movieId: movie._id,
            theaterId: theater._id,
            screen: String(screen),
            date,
            time,
            startsAt,
            endsAt: new Date(startsAt.getTime() + movie.durationMinutes * 60000),
            price: priceFor(theater.basePrice, date, minutes),
            totalSeats: seats,
            seatsPerRow: seatsPerRowFor(seats),
            bookedCount: 0,
            status: 'scheduled',
            seats: {},
            hasLocks: false,
            autoScheduled: true,
          });
        }
      }
    }
  }

  if (!docs.length) return 0;
  await Showtime.insertMany(docs, { ordered: false });
  socket.catalogChanged('showtime', 'scheduled');
  return docs.length;
}

/**
 * Regenerates the automatic schedule so new or newly active movies get shows
 * straight away. Only whole screen-days are replaced, and only when every show
 * on them is automatic, has not started, has no seat locks and has never had a
 * booking of any kind. Anything an admin made, or a customer touched, stays.
 * Returns { removed, created }.
 */
async function rebuildSchedule({ days = config.autoScheduleDays, now = new Date() } = {}) {
  if (!days || days < 1) return { removed: 0, created: 0 };
  const Booking = require('../models/Booking'); // lazy: Booking pulls in more models than this file needs
  const today = localDateString(now);
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  const shows = await Showtime.find({ date: { $in: dates } }).select('theaterId screen date autoScheduled startsAt bookedCount hasLocks');
  const withBookings = new Set((await Booking.distinct('showtimeId', { showtimeId: { $in: shows.map((s) => s._id) } })).map(String));

  const groups = new Map();
  for (const s of shows) {
    const key = `${s.theaterId}|${s.screen}|${s.date}`;
    const free = s.autoScheduled && s.startsAt > now && !s.bookedCount && !s.hasLocks && !withBookings.has(String(s._id));
    const g = groups.get(key) || { ids: [], free: true };
    g.ids.push(s._id);
    g.free = g.free && free;
    groups.set(key, g);
  }
  const ids = [...groups.values()].filter((g) => g.free).flatMap((g) => g.ids);
  // The conditions are repeated in the delete itself, so a booking that lands meanwhile keeps its show.
  const { deletedCount } = ids.length
    ? await Showtime.deleteMany({ _id: { $in: ids }, autoScheduled: true, bookedCount: 0, hasLocks: { $ne: true }, startsAt: { $gt: now } })
    : { deletedCount: 0 };
  const created = await fillSchedule({ days, now });
  if (deletedCount && !created) socket.catalogChanged('showtime', 'scheduled');
  return { removed: deletedCount, created };
}

/** Moves showtimes and movies along as time passes. Returns what changed. */
async function updateStatuses(now = new Date()) {
  // Shows that just started. endsAt is filled in for older records that lack it.
  const starting = await Showtime.find({ status: 'scheduled', startsAt: { $lte: now } })
    .select('startsAt endsAt movieId')
    .populate('movieId', 'durationMinutes');
  if (starting.length) {
    await Showtime.bulkWrite(
      starting.map((st) => {
        const minutes = (st.movieId && st.movieId.durationMinutes) || 180;
        const endsAt = st.endsAt || new Date(st.startsAt.getTime() + minutes * 60000);
        return { updateOne: { filter: { _id: st._id, status: 'scheduled' }, update: { $set: { status: 'ongoing', endsAt } } } };
      })
    );
  }
  const ended = await Showtime.updateMany({ status: 'ongoing', endsAt: { $lte: now } }, { $set: { status: 'completed' } });

  const released = await Movie.updateMany(
    { status: 'upcoming', releaseDate: { $lte: now } },
    { $set: { status: 'active' } }
  );

  const result = { started: starting.length, completed: ended.modifiedCount, released: released.modifiedCount };
  if (result.started || result.completed) socket.catalogChanged('showtime', 'status');
  if (result.released) socket.catalogChanged('movie', 'released');
  return result;
}

module.exports = { fillSchedule, rebuildSchedule, updateStatuses, priceFor, slotsFor };
