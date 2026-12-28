const http = require('http');
const { config, validateConfig, configWarnings } = require('./src/config/env');
const { connectDB, disconnectDB } = require('./src/config/db');
const { createApp } = require('./src/app');
const socketService = require('./src/services/socketService');
const { sweep } = require('./src/services/bookingService');
const schedule = require('./src/services/scheduleService');
const tmdb = require('./src/services/tmdbService');
const Movie = require('./src/models/Movie');
const { logger, forArea } = require('./src/utils/logger');

const HOUR = 3600 * 1000;
const logError = (area) => (err) => forArea(area).error({ err }, `${area} failed`);
/** After a stop signal, connections get this long to finish before the process exits anyway. */
const SHUTDOWN_GRACE_MS = 10_000;

async function fillSchedule() {
  const created = await schedule.fillSchedule();
  if (created) forArea('schedule').info({ created, days: config.autoScheduleDays }, 'showtimes added');
}

/** Imports from TMDB unless the last import is more recent than TMDB_SYNC_HOURS (restarts don't re-import). */
async function syncTmdb({ force = false } = {}) {
  if (!force) {
    const last = await Movie.findOne({ tmdbId: { $type: 'number' } }).sort({ updatedAt: -1 }).select('updatedAt');
    if (last && Date.now() - last.updatedAt.getTime() < config.tmdb.syncHours * HOUR) return;
  }
  const r = await tmdb.importMovies();
  forArea('tmdb').info({ ...r, region: config.tmdb.region }, 'movies imported');
  if (r.created) {
    const s = await schedule.rebuildSchedule();
    forArea('schedule').info({ removed: s.removed, created: s.created }, 'schedule rebuilt');
  }
}

async function start() {
  try {
    validateConfig();
  } catch (err) {
    logger.fatal(err.message);
    process.exit(1);
  }
  for (const w of configWarnings()) forArea('config').warn(w);

  await connectDB(config.mongodbUri);
  forArea('db').info('connected to MongoDB');

  const app = createApp();
  const server = http.createServer(app);
  socketService.init(server, config.frontendUrls);

  const sweeper = setInterval(() => {
    sweep().catch(logError('sweep'));
    schedule.updateStatuses().catch(logError('status'));
  }, config.sweepIntervalMs);

  // Realistic schedule: statuses first (so today's finished shows are marked), then fill the days ahead.
  await schedule.updateStatuses().catch(logError('status'));
  if (config.autoScheduleDays) await fillSchedule().catch(logError('schedule'));
  const timers = [sweeper];
  if (config.autoScheduleDays) timers.push(setInterval(() => fillSchedule().catch(logError('schedule')), HOUR));

  if (tmdb.isConfigured()) {
    syncTmdb().catch(logError('tmdb')); // in the background: the API starts without waiting for TMDB
    if (config.tmdb.syncHours) timers.push(setInterval(() => syncTmdb({ force: true }).catch(logError('tmdb')), config.tmdb.syncHours * HOUR));
  } else {
    forArea('tmdb').info('TMDB_API_KEY not set: using the movies already in the database (see README to import real ones)');
  }

  server.listen(config.port, () => {
    logger.info(`FilmFlex API on http://localhost:${config.port}/api (${config.nodeEnv})`);
  });

  let stopping = false;
  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'shutting down');
    // Never hang: a stuck connection must not keep a stopped container alive forever.
    setTimeout(() => {
      logger.error('shutdown took too long; exiting');
      process.exit(1);
    }, SHUTDOWN_GRACE_MS).unref();
    timers.forEach(clearInterval);
    socketService.close();
    // Stop taking new requests and wait for the ones in flight, then close the database.
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
