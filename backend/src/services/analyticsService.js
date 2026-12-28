const Booking = require('../models/Booking');
const Showtime = require('../models/Showtime');
const Movie = require('../models/Movie');
const Theater = require('../models/Theater');
const User = require('../models/User');
const { localDateString, addDays, startOfLocalDay } = require('../utils/time');
const { formatINR, formatCount } = require('../utils/format');

/**
 * Revenue = sum of totalAmount over CONFIRMED bookings (what customers paid).
 * Cancelled/refunded bookings are excluded. All dates are IST.
 */
const TZ = '+05:30';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const confirmed = { status: 'confirmed' };

const ticketsExpr = { $size: '$seats' };

function monthKey(dateStr) {
  return dateStr.slice(0, 7); // "YYYY-MM"
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function pctChange(cur, prev, suffix = 'vs last month') {
  if (!prev) return { change: cur ? `+${formatCount(cur)} this month` : 'No change', positive: true };
  const pct = Math.round(((cur - prev) / prev) * 100);
  return { change: `${pct >= 0 ? '+' : ''}${pct}% ${suffix}`, positive: pct >= 0 };
}

/** Sums of confirmed bookings grouped by an expression over confirmedAt or a field. */
async function sumBookings(match, groupId) {
  return Booking.aggregate([
    { $match: { ...confirmed, ...match } },
    { $group: { _id: groupId, revenue: { $sum: '$totalAmount' }, tickets: { $sum: ticketsExpr }, bookings: { $sum: 1 }, subtotal: { $sum: '$subtotal' } } },
  ]);
}

const confirmedDay = { $dateToString: { format: '%Y-%m-%d', date: '$confirmedAt', timezone: TZ } };

async function stats() {
  const thisMonth = monthKey(localDateString());
  const lastMonth = shiftMonth(thisMonth, -1);
  const monthStart = startOfLocalDay(`${thisMonth}-01`);
  const lastMonthStart = startOfLocalDay(`${lastMonth}-01`);

  const [totals] = await sumBookings({}, null);
  const byMonth = await sumBookings(
    { confirmedAt: { $gte: lastMonthStart } },
    { $dateToString: { format: '%Y-%m', date: '$confirmedAt', timezone: TZ } }
  );
  const m = (k) => byMonth.find((r) => r._id === k) || { revenue: 0, bookings: 0 };

  const [activeMovies, newMovies, users, newUsers, lastMonthUsers] = await Promise.all([
    Movie.countDocuments({ status: 'active' }),
    Movie.countDocuments({ createdAt: { $gte: monthStart } }),
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'user', createdAt: { $gte: monthStart } }),
    User.countDocuments({ role: 'user', createdAt: { $gte: lastMonthStart, $lt: monthStart } }),
  ]);

  return {
    stats: [
      { title: 'Total Bookings', value: formatCount(totals ? totals.bookings : 0), ...pctChange(m(thisMonth).bookings, m(lastMonth).bookings) },
      { title: 'Revenue', value: formatINR(totals ? totals.revenue : 0), ...pctChange(m(thisMonth).revenue, m(lastMonth).revenue) },
      { title: 'Active Movies', value: formatCount(activeMovies), change: `+${newMovies} added this month`, positive: true },
      { title: 'Users', value: formatCount(users), ...pctChange(newUsers, lastMonthUsers, 'new users vs last month') },
    ],
  };
}

function daysBack(n) {
  const today = localDateString();
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
}

async function dailySales(startDate, endDate) {
  const rows = await sumBookings(
    { confirmedAt: { $gte: startOfLocalDay(startDate), $lt: startOfLocalDay(addDays(endDate, 1)) } },
    confirmedDay
  );
  const byDay = new Map(rows.map((r) => [r._id, r]));
  const out = [];
  for (let d = startDate; d <= endDate; d = addDays(d, 1)) out.push({ date: d, row: byDay.get(d) });
  return out;
}

async function revenueLast7Days() {
  const days = daysBack(7);
  const rows = await dailySales(days[0], days[6]);
  return rows.map(({ date, row }) => {
    const [, mm, dd] = date.split('-');
    return { name: `${MONTHS[Number(mm) - 1]} ${Number(dd)}`, date, revenue: row ? row.revenue : 0 };
  });
}

async function genres() {
  const rows = await sumBookings({}, '$movieId');
  const movies = await Movie.find({ _id: { $in: rows.map((r) => r._id) } }).select('genre');
  const genreOf = new Map(movies.map((m) => [String(m._id), m.genre]));
  const totals = new Map();
  for (const r of rows) {
    for (const g of genreOf.get(String(r._id)) || ['Unknown']) totals.set(g, (totals.get(g) || 0) + r.tickets);
  }
  return [...totals.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

async function theaterOccupancy() {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const rows = await Showtime.aggregate([
    { $match: { startsAt: { $gte: since }, status: { $ne: 'cancelled' } } },
    { $group: { _id: '$theaterId', booked: { $sum: '$bookedCount' }, total: { $sum: '$totalSeats' } } },
  ]);
  const theaters = await Theater.find({ _id: { $in: rows.map((r) => r._id) } }).select('name');
  const nameOf = new Map(theaters.map((t) => [String(t._id), t.name]));
  return rows
    .filter((r) => nameOf.has(String(r._id)))
    .map((r) => ({ name: nameOf.get(String(r._id)), value: r.total ? Math.round((r.booked / r.total) * 100) : 0 }))
    .sort((a, b) => b.value - a.value);
}

async function topMovies(limit = 5) {
  const rows = (await sumBookings({}, '$movieId')).sort((a, b) => b.tickets - a.tickets).slice(0, limit);
  const movies = await Movie.find({ _id: { $in: rows.map((r) => r._id) } }).select('title posterUrl');
  const byId = new Map(movies.map((m) => [String(m._id), m]));
  return rows
    .filter((r) => byId.has(String(r._id)))
    .map((r) => {
      const m = byId.get(String(r._id));
      return { _id: m._id, title: m.title, poster: m.posterUrl, bookings: r.bookings, tickets: r.tickets, revenue: formatINR(r.revenue), revenueValue: r.revenue };
    });
}

async function monthlyRevenue() {
  const thisMonth = monthKey(localDateString());
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth, i - 11));
  const rows = await sumBookings(
    { confirmedAt: { $gte: startOfLocalDay(`${months[0]}-01`) } },
    { $dateToString: { format: '%Y-%m', date: '$confirmedAt', timezone: TZ } }
  );
  const byMonth = new Map(rows.map((r) => [r._id, r.revenue]));
  return months.map((ym) => ({ month: MONTHS[Number(ym.slice(5)) - 1], yearMonth: ym, revenue: byMonth.get(ym) || 0 }));
}

const AGE_BUCKETS = [
  ['Under 18', 0, 17], ['18-24', 18, 24], ['25-34', 25, 34], ['35-44', 35, 44], ['45-54', 45, 54], ['55+', 55, 200],
];

function ageOn(dob, now) {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** Share of tickets by customer age. Guests and users without a date of birth count as "Unknown". */
async function demographics() {
  const rows = await sumBookings({}, '$userId');
  const users = await User.find({ _id: { $in: rows.map((r) => r._id).filter(Boolean) } }).select('dateOfBirth');
  const dobOf = new Map(users.map((u) => [String(u._id), u.dateOfBirth]));
  const now = new Date();
  const totals = new Map();
  let all = 0;
  for (const r of rows) {
    const dob = r._id ? dobOf.get(String(r._id)) : null;
    let bucket = 'Unknown';
    if (dob) {
      const age = ageOn(dob, now);
      const b = AGE_BUCKETS.find(([, lo, hi]) => age >= lo && age <= hi);
      if (b) bucket = b[0];
    }
    totals.set(bucket, (totals.get(bucket) || 0) + r.tickets);
    all += r.tickets;
  }
  if (!all) return [];
  return [...AGE_BUCKETS.map((b) => b[0]), 'Unknown']
    .filter((name) => totals.get(name))
    .map((name) => ({ name, value: Math.round((totals.get(name) / all) * 100), tickets: totals.get(name) }));
}

async function weeklyTrends() {
  const days = daysBack(7);
  const rows = await dailySales(days[0], days[6]);
  const byWeekday = new Map();
  for (const { date, row } of rows) {
    byWeekday.set(WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()], row ? row.tickets : 0);
  }
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({ day, tickets: byWeekday.get(day) || 0 }));
}

function defaultRange(startDate, endDate, back = 13) {
  const end = endDate || localDateString();
  return { start: startDate || addDays(end, -back), end };
}

async function dailyTicketSales(startDate, endDate) {
  const { start, end } = defaultRange(startDate, endDate);
  return (await dailySales(start, end)).map(({ date, row }) => ({
    date,
    tickets: row ? row.tickets : 0,
    price: row && row.tickets ? Math.round(row.subtotal / row.tickets) : 0,
    revenue: row ? row.revenue : 0,
  }));
}

/** Revenue per showtime id from confirmed bookings. */
async function revenueByShowtime(showtimeIds) {
  const rows = await sumBookings({ showtimeId: { $in: showtimeIds } }, '$showtimeId');
  return new Map(rows.map((r) => [String(r._id), r.revenue]));
}

async function showtimesInRange(start, end) {
  return Showtime.find({ date: { $gte: start, $lte: end }, status: { $ne: 'cancelled' } })
    .sort({ startsAt: 1 })
    .populate('movieId', 'title posterUrl releaseDate')
    .populate('theaterId', 'name');
}

async function showtimeRevenue(startDate, endDate) {
  const { start, end } = defaultRange(startDate, endDate, 0);
  const showtimes = await showtimesInRange(start, end);
  const revenue = await revenueByShowtime(showtimes.map((s) => s._id));
  return showtimes.map((s) => ({
    id: s._id,
    movieId: s.movieId ? s.movieId._id : null,
    movieTitle: s.movieId ? s.movieId.title : 'Deleted movie',
    theaterId: s.theaterId ? s.theaterId._id : null,
    theaterName: s.theaterId ? s.theaterId.name : 'Deleted theater',
    date: s.date,
    time: s.time,
    revenue: revenue.get(String(s._id)) || 0,
    totalSeats: s.totalSeats,
    bookedSeats: s.bookedCount,
    availableSeats: s.availableSeats,
    price: s.price,
    screen: s.screen,
    posterUrl: s.movieId ? s.movieId.posterUrl : '',
  }));
}

function groupShowtimeRowsByMovie(rows, date) {
  const map = new Map();
  for (const r of rows) {
    const key = String(r.movieId);
    if (!map.has(key)) {
      map.set(key, { date, movieId: r.movieId, id: r.movieId, title: r.movieTitle, revenue: 0, totalSeats: 0, bookedSeats: 0, availableSeats: 0, posterUrl: r.posterUrl });
    }
    const m = map.get(key);
    m.revenue += r.revenue;
    m.totalSeats += r.totalSeats;
    m.bookedSeats += r.bookedSeats;
    m.availableSeats += r.availableSeats;
  }
  return [...map.values()];
}

async function movieRevenue(startDate, endDate) {
  const { start, end } = defaultRange(startDate, endDate, 29);
  const rows = await showtimeRevenue(start, end);
  const movies = groupShowtimeRowsByMovie(rows, null);
  const ids = movies.map((m) => m.movieId);
  const [details, lastShows] = await Promise.all([
    Movie.find({ _id: { $in: ids } }).select('releaseDate'),
    Showtime.aggregate([{ $match: { movieId: { $in: ids } } }, { $group: { _id: '$movieId', last: { $max: '$date' } } }]),
  ]);
  const rel = new Map(details.map((d) => [String(d._id), d.releaseDate]));
  const last = new Map(lastShows.map((l) => [String(l._id), l.last]));
  return movies
    .map(({ date: _omitDate, movieId, ...m }) => ({ ...m, releaseDate: rel.get(String(movieId)) || null, endDate: last.get(String(movieId)) || null }))
    .sort((a, b) => b.revenue - a.revenue);
}

async function historicalRevenue(days = 30) {
  const end = localDateString();
  const start = addDays(end, -(days - 1));
  const rows = await showtimeRevenue(start, end);
  const byDate = new Map();
  for (const r of rows) {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
  }
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({
    date,
    showtimeRevenue: [{
      date,
      totalRevenue: list.reduce((s, r) => s + r.revenue, 0),
      totalSeats: list.reduce((s, r) => s + r.totalSeats, 0),
      bookedSeats: list.reduce((s, r) => s + r.bookedSeats, 0),
      availableSeats: list.reduce((s, r) => s + r.availableSeats, 0),
      showtimes: list.length,
    }],
    movieRevenue: groupShowtimeRowsByMovie(list, date),
  }));
}

module.exports = {
  stats,
  revenueLast7Days,
  genres,
  theaterOccupancy,
  topMovies,
  monthlyRevenue,
  demographics,
  weeklyTrends,
  dailyTicketSales,
  movieRevenue,
  showtimeRevenue,
  historicalRevenue,
};
