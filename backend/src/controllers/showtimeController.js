const Showtime = require('../models/Showtime');
const Movie = require('../models/Movie');
const Theater = require('../models/Theater');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const { sendPage } = require('../utils/paginate');
const { escapeRegex } = require('../utils/format');
const { localDateString, toInstant, isValidDateString } = require('../utils/time');
const { seatsPerRowFor } = require('../services/seatService');
const bookingService = require('../services/bookingService');
const socket = require('../services/socketService');

const MOVIE_FIELDS = 'title description posterUrl backdropUrl duration durationMinutes genre releaseDate status price director cast rating trailer';
const THEATER_FIELDS = 'name location screens status';
const CLEANUP_MINUTES = 15; // gap required between shows on the same screen

const populated = (query) => query.populate('movieId', MOVIE_FIELDS).populate('theaterId', THEATER_FIELDS);

const timeEntry = (st) => ({
  id: st._id,
  time: st.time,
  screen: st.screen,
  price: st.price,
  availableSeats: st.availableSeats,
  totalSeats: st.totalSeats,
  date: st.date,
  status: st.status,
});

const movieSummary = (m) => ({
  _id: m._id,
  title: m.title,
  posterUrl: m.posterUrl,
  duration: m.duration,
  durationMinutes: m.durationMinutes,
  genre: m.genre,
  rating: m.rating,
});

/** [{ movie, times: [...] }] from showtimes with movieId populated, in start order. */
function groupByMovie(showtimes) {
  const map = new Map();
  for (const st of showtimes) {
    if (!st.movieId) continue;
    const key = String(st.movieId._id);
    if (!map.has(key)) map.set(key, { movie: movieSummary(st.movieId), times: [] });
    map.get(key).times.push(timeEntry(st));
  }
  return [...map.values()];
}

/**
 * Default listing: shows that have not started yet and are not cancelled.
 * all=true (the admin screens) returns everything, past shows included.
 */
function showtimeFilter(q) {
  const filter = {};
  if (q.all !== 'true') filter.startsAt = { $gt: new Date() };
  if (q.movieId) filter.movieId = q.movieId;
  if (q.theaterId) filter.theaterId = q.theaterId;
  if (q.date) filter.date = q.date;
  else if (q.all !== 'true') filter.date = { $gte: localDateString() };
  if (q.status) filter.status = q.status;
  else if (q.all !== 'true') filter.status = { $ne: 'cancelled' };
  return filter;
}

async function listShowtimes(req, res) {
  const q = req.validQuery;
  const filter = showtimeFilter(q);

  if (q.grouped === 'true') {
    // Grouped results are nested by theater, so they are bounded by day instead of by page:
    // one date (today when none is given).
    if (!q.date) filter.date = localDateString();
    const theaterFilter = { status: 'active' };
    if (q.theaterId) theaterFilter._id = q.theaterId;
    const theaters = await Theater.find(theaterFilter).select('name location').sort({ name: 1 });
    const showtimes = await Showtime.find({ ...filter, theaterId: { $in: theaters.map((t) => t._id) } })
      .sort({ startsAt: 1 })
      .populate('movieId', 'title posterUrl duration durationMinutes genre rating');
    const result = theaters
      .map((t) => ({
        theater: { _id: t._id, name: t.name, location: t.location },
        movies: groupByMovie(showtimes.filter((s) => String(s.theaterId) === String(t._id))),
      }))
      .filter((g) => g.movies.length > 0);
    return res.json(result);
  }

  if (q.search) {
    // Search by movie title or theater name, in the database, so it works across pages.
    const rx = { $regex: escapeRegex(q.search), $options: 'i' };
    const [movieIds, theaterIds] = await Promise.all([Movie.find({ title: rx }).distinct('_id'), Theater.find({ name: rx }).distinct('_id')]);
    filter.$or = [{ movieId: { $in: movieIds } }, { theaterId: { $in: theaterIds } }];
  }
  await sendPage(req, res, { model: Showtime, filter, query: populated(Showtime.find(filter).sort({ startsAt: 1, _id: 1 })), defaultLimit: 100, maxLimit: 500 });
}

async function availableDates(_req, res) {
  const dates = await Showtime.distinct('date', { date: { $gte: localDateString() }, status: 'scheduled', startsAt: { $gt: new Date() } });
  res.json(dates.sort());
}

async function dateRange(req, res) {
  const { startDate, endDate } = req.validQuery;
  if (startDate > endDate) throw ApiError.badRequest('startDate must be on or before endDate');
  const filter = { date: { $gte: startDate, $lte: endDate } };
  await sendPage(req, res, { model: Showtime, filter, query: populated(Showtime.find(filter).sort({ startsAt: 1, _id: 1 })), defaultLimit: 100, maxLimit: 500 });
}

async function getShowtime(req, res) {
  const st = await populated(Showtime.findById(req.params.id));
  if (!st) throw ApiError.notFound('Showtime not found');
  res.json(st);
}

/** Throws 409 if [start, end) overlaps another show on the same screen. */
async function assertNoOverlap({ theaterId, screen, startsAt, durationMinutes, excludeId }) {
  const start = startsAt.getTime();
  const end = start + (durationMinutes + CLEANUP_MINUTES) * 60000;
  const dayMs = 24 * 3600 * 1000;
  const candidates = await Showtime.find({
    theaterId,
    screen,
    status: { $ne: 'cancelled' },
    _id: { $ne: excludeId },
    startsAt: { $gt: new Date(start - dayMs), $lt: new Date(end) },
  }).populate('movieId', 'title durationMinutes');
  for (const c of candidates) {
    const cStart = c.startsAt.getTime();
    const cEnd = cStart + (((c.movieId && c.movieId.durationMinutes) || 180) + CLEANUP_MINUTES) * 60000;
    if (cStart < end && start < cEnd) {
      throw ApiError.conflict(
        `Screen ${screen} is busy: "${c.movieId ? c.movieId.title : 'another show'}" runs at ${c.time} on ${c.date} (shows need a ${CLEANUP_MINUTES}-minute gap).`
      );
    }
  }
}

async function loadRefs(movieId, theaterId) {
  const [movie, theater] = await Promise.all([Movie.findById(movieId), Theater.findById(theaterId)]);
  if (!movie) throw ApiError.badRequest('Movie not found');
  if (!theater) throw ApiError.badRequest('Theater not found');
  return { movie, theater };
}

function checkScreen(theater, screen) {
  if (parseInt(screen, 10) > theater.screens) {
    throw ApiError.badRequest(`${theater.name} only has ${theater.screens} screens`);
  }
}

async function createShowtime(req, res) {
  const b = req.body;
  const { movie, theater } = await loadRefs(b.movieId, b.theaterId);
  if (theater.status !== 'active') throw ApiError.badRequest(`${theater.name} is not active`);
  if (movie.status === 'archived') throw ApiError.badRequest('Cannot schedule an archived movie');
  checkScreen(theater, b.screen);
  const startsAt = toInstant(b.date, b.time);
  if (!startsAt || !isValidDateString(b.date)) throw ApiError.badRequest('Invalid date or time');
  if (startsAt <= new Date()) throw ApiError.badRequest('Showtimes must be in the future');
  await assertNoOverlap({ theaterId: theater._id, screen: b.screen, startsAt, durationMinutes: movie.durationMinutes });

  const st = await Showtime.create({
    movieId: movie._id,
    theaterId: theater._id,
    screen: b.screen,
    date: b.date,
    time: b.time,
    startsAt,
    endsAt: new Date(startsAt.getTime() + movie.durationMinutes * 60000),
    price: b.price,
    totalSeats: b.totalSeats,
    seatsPerRow: seatsPerRowFor(b.totalSeats),
    status: b.status || 'scheduled',
  });
  socket.catalogChanged('showtime', 'created', st._id);
  res.status(201).json(await populated(Showtime.findById(st._id)));
}

async function updateShowtime(req, res) {
  const st = await Showtime.findById(req.params.id);
  if (!st) throw ApiError.notFound('Showtime not found');
  const b = req.body;
  const hasBookings = st.bookedCount > 0 || (await Booking.exists({ showtimeId: st._id, status: 'pending' }));

  const layoutChanged = ['movieId', 'theaterId', 'screen', 'date', 'time', 'totalSeats'].some(
    (k) => b[k] !== undefined && String(b[k]) !== String(st[k])
  );
  if (layoutChanged && hasBookings) {
    throw ApiError.conflict('This showtime has bookings: only the price and status can change. Cancel it and create a new one instead.');
  }

  if (layoutChanged) {
    const movieId = b.movieId || st.movieId;
    const theaterId = b.theaterId || st.theaterId;
    const { movie, theater } = await loadRefs(movieId, theaterId);
    const screen = b.screen || st.screen;
    checkScreen(theater, screen);
    const date = b.date || st.date;
    const time = b.time || st.time;
    const startsAt = toInstant(date, time);
    if (!startsAt) throw ApiError.badRequest('Invalid date or time');
    await assertNoOverlap({ theaterId, screen, startsAt, durationMinutes: movie.durationMinutes, excludeId: st._id });
    const endsAt = new Date(startsAt.getTime() + movie.durationMinutes * 60000);
    Object.assign(st, { movieId, theaterId, screen, date, time, startsAt, endsAt });
    if (b.totalSeats !== undefined) {
      st.totalSeats = b.totalSeats;
      st.seatsPerRow = seatsPerRowFor(b.totalSeats);
      st.seats = new Map(); // no bookings, so the layout can be rebuilt
    }
  }
  if (b.price !== undefined) st.price = b.price; // affects new bookings only
  const cancelling = b.status === 'cancelled' && st.status !== 'cancelled';
  if (b.status !== undefined) st.status = b.status;
  await st.save();

  let cancelled = 0;
  if (cancelling) cancelled = await bookingService.cancelAllForShowtime(st._id);
  const out = (await populated(Showtime.findById(st._id))).toJSON();
  if (cancelling) out.cancelledBookings = cancelled;
  socket.catalogChanged('showtime', 'updated', st._id);
  res.json(out);
}

async function deleteShowtime(req, res) {
  const st = await Showtime.findById(req.params.id);
  if (!st) throw ApiError.notFound('Showtime not found');
  if (await Booking.exists({ showtimeId: st._id })) {
    throw ApiError.conflict('This showtime has bookings. Set its status to "cancelled" instead (customers are refunded automatically).');
  }
  await st.deleteOne();
  socket.catalogChanged('showtime', 'deleted', st._id);
  res.json({ message: 'Showtime deleted', _id: st._id });
}

module.exports = {
  groupByMovie,
  listShowtimes,
  availableDates,
  dateRange,
  getShowtime,
  createShowtime,
  updateShowtime,
  deleteShowtime,
};
