/**
 * Seeds the database with the FilmFlex sample data, one admin account, the
 * promo codes and default settings. Safe to run repeatedly: records are
 * matched by title / name / code / slot, so nothing is duplicated.
 *
 *   npm run seed            # upsert sample data
 *   npm run seed -- --reset # delete movies, theaters, showtimes, bookings and promos first
 *
 * The admin comes from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME in .env.
 */
const { config, validateConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Movie = require('../src/models/Movie');
const Theater = require('../src/models/Theater');
const Showtime = require('../src/models/Showtime');
const Booking = require('../src/models/Booking');
const Promo = require('../src/models/Promo');
const Settings = require('../src/models/Settings');
const { seedMovies, seedTheaters } = require('../seedData');
const { parseDurationMinutes, formatDuration } = require('../src/utils/time');
const { parseAmount } = require('../src/utils/format');
const schedule = require('../src/services/scheduleService');

const DAYS_OF_SHOWS = 7;

// From the Offers page. Its "valid until" dates were all in 2025, so they are
// seeded as ongoing; set validUntil in the database to give them an end date.
const PROMOS = [
  { code: 'FLEX20', title: 'Tuesday Special', description: 'Get 20% off all movie tickets every Tuesday.', imageUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728', type: 'discount', discount: 20, daysOfWeek: [2] },
  { code: 'FAMILY4', title: 'Weekend Family Pack', description: 'Buy 4 tickets and get a free large popcorn on weekends.', imageUrl: 'https://images.unsplash.com/photo-1521967906867-14ec9d64bee8', type: 'combo', discount: 0, minSeats: 4, daysOfWeek: [0, 6], note: 'Show your booking at the snack counter.' },
  { code: 'STUDENT10', title: 'Student Discount', description: '10% off with valid student ID. Available any day.', imageUrl: 'https://images.unsplash.com/photo-1606639405070-a3113b9043b9', type: 'discount', discount: 10, note: 'A valid student ID is checked at entry.' },
  { code: 'MORNING30', title: 'Morning Show Deal', description: '30% off tickets for all shows before 12 PM.', imageUrl: 'https://images.unsplash.com/photo-1578849278619-e73a158e76c9', type: 'discount', discount: 30, beforeHour: 12 },
  { code: 'PREMIUM5', title: 'Premium Experience', description: 'Upgrade to premium seating for just ₹50 more.', imageUrl: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c', type: 'upgrade', discount: 0, note: 'Ask at the box office.' },
  { code: 'MEMBOGO', title: 'Member Mondays', description: 'Members get buy-one-get-one-free tickets every Monday.', imageUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1', type: 'bogo', discount: 50, daysOfWeek: [1], membersOnly: true, minSeats: 2 },
];

function log(msg) {
  console.log(`[seed] ${msg}`);
}

async function seedAdmin() {
  const { email, password, name } = config.admin;
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env to create the admin account.');
  }
  if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters.');
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      await existing.save();
      log(`Promoted existing user ${email} to admin (password unchanged).`);
    } else {
      log(`Admin ${email} already exists (password unchanged).`);
    }
    return;
  }
  await User.create({ name, email, password, role: 'admin' });
  log(`Created admin ${email}.`);
}

async function seedMoviesAndTheaters() {
  const movieIds = new Map();
  for (const m of seedMovies) {
    const minutes = parseDurationMinutes(m.duration);
    const doc = {
      title: m.title,
      description: m.description,
      posterUrl: m.posterUrl,
      backdropUrl: m.backdropUrl,
      duration: formatDuration(minutes),
      durationMinutes: minutes,
      genre: m.genre,
      releaseDate: m.releaseDate,
      status: m.status,
      price: `₹${parseAmount(m.price)}`,
      director: m.director,
      cast: m.cast,
      rating: m.rating,
      trailer: m.trailer,
      isFeatured: m.rating >= 8.7, // the highest-rated films headline the home page
    };
    const saved = await Movie.findOneAndUpdate({ title: m.title }, { $set: doc }, { upsert: true, returnDocument: 'after', runValidators: true });
    movieIds.set(m.id, saved);
  }
  log(`Movies: ${movieIds.size}`);

  const theaterIds = new Map();
  for (const t of seedTheaters) {
    const doc = {
      name: t.name,
      location: t.location,
      screens: parseInt(t.screens, 10),
      totalSeats: parseInt(t.capacity, 10),
      status: t.status,
      description: t.description,
      amenities: t.amenities,
      features: t.amenities,
      established: t.established,
      seatingTypes: t.seatingTypes,
      imageUrl: t.imageUrl,
      basePrice: t.basePrice,
    };
    const saved = await Theater.findOneAndUpdate({ name: t.name }, { $set: doc }, { upsert: true, returnDocument: 'after', runValidators: true });
    theaterIds.set(t.id, saved);
  }
  log(`Theaters: ${theaterIds.size}`);
  return { movieIds, theaterIds };
}

/**
 * Shows for today and the next DAYS_OF_SHOWS - 1 days, generated the same way the
 * server keeps its schedule rolling. Screen-days that already have shows are kept.
 */
async function seedShowtimeSchedule() {
  await schedule.updateStatuses();
  const created = await schedule.fillSchedule({ days: DAYS_OF_SHOWS });
  const upcoming = await Showtime.countDocuments({ startsAt: { $gt: new Date() }, status: 'scheduled' });
  log(`Showtimes: ${created} created, ${upcoming} upcoming in total (next ${DAYS_OF_SHOWS} days).`);
}

async function seedPromos() {
  for (const p of PROMOS) {
    await Promo.updateOne({ code: p.code }, { $set: { active: true, validUntil: null, ...p } }, { upsert: true });
  }
  log(`Promos: ${PROMOS.length}`);
}

/**
 * The app was renamed from "FlimFlex" to "FilmFlex". Databases seeded before the
 * rename still hold the old defaults; replace them, leaving customised values alone.
 */
async function renameOldBrand() {
  const fixes = [
    [Settings, { siteName: 'FlimFlex' }, { siteName: 'FilmFlex' }],
    [Settings, { 'emailSettings.emailFooter': '© FlimFlex - Your premier movie ticket booking service.' }, { 'emailSettings.emailFooter': '© FilmFlex - Your premier movie ticket booking service.' }],
    [User, { name: 'FlimFlex Admin', role: 'admin' }, { name: 'FilmFlex Admin' }],
  ];
  let changed = 0;
  for (const [Model, filter, set] of fixes) changed += (await Model.updateMany(filter, { $set: set })).modifiedCount;
  if (changed) log(`Renamed ${changed} old "FlimFlex" value(s) to "FilmFlex".`);
}

async function main() {
  validateConfig();
  await connectDB(config.mongodbUri);
  log(`Connected to ${config.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);

  if (process.argv.includes('--reset')) {
    await Promise.all([Movie.deleteMany({}), Theater.deleteMany({}), Showtime.deleteMany({}), Booking.deleteMany({}), Promo.deleteMany({})]);
    log('Reset: removed movies, theaters, showtimes, bookings and promos (users kept).');
  }

  await seedAdmin();
  await seedMoviesAndTheaters();
  await seedShowtimeSchedule();
  await seedPromos();
  await Settings.getSingleton();
  await renameOldBrand();
  await Promise.all([User, Movie, Theater, Showtime, Booking, Promo, Settings].map((M) => M.syncIndexes()));
  log('Done.');
}

main()
  .catch((err) => {
    console.error(`[seed] Failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
