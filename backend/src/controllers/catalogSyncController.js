const ApiError = require('../utils/ApiError');
const { config } = require('../config/env');
const tmdb = require('../services/tmdbService');
const schedule = require('../services/scheduleService');

/** Lets the admin screens show what is available. */
async function status(_req, res) {
  res.json({
    tmdbConfigured: tmdb.isConfigured(),
    tmdbRegion: config.tmdb.region,
    tmdbSyncHours: config.tmdb.syncHours,
    autoScheduleDays: config.autoScheduleDays,
  });
}

/** Imports TMDB's now-playing and upcoming movies, then gives them shows. */
async function importTmdb(_req, res) {
  if (!tmdb.isConfigured()) {
    throw ApiError.unavailable('TMDB import is off: set TMDB_API_KEY in backend/.env (free key from themoviedb.org -> Settings -> API) and restart the server.');
  }
  let movies;
  try {
    movies = await tmdb.importMovies();
  } catch (err) {
    if (err instanceof tmdb.TmdbError) throw new ApiError(502, err.message);
    throw err;
  }
  const showtimes = await schedule.rebuildSchedule();
  res.json({ movies, showtimes });
}

/** Regenerates the free part of the automatic schedule (see scheduleService.rebuildSchedule). */
async function rebuildSchedule(_req, res) {
  if (!config.autoScheduleDays) throw ApiError.badRequest('The automatic schedule is off (AUTO_SCHEDULE_DAYS=0).');
  res.json({ showtimes: await schedule.rebuildSchedule() });
}

module.exports = { status, importTmdb, rebuildSchedule };
