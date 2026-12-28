const http = require('http');
const { config, validateConfig, configWarnings } = require('./src/config/env');
const { connectDB, disconnectDB } = require('./src/config/db');
const { createApp } = require('./src/app');
const socketService = require('./src/services/socketService');
const { sweep } = require('./src/services/bookingService');
const schedule = require('./src/services/scheduleService');
const tmdb = require('./src/services/tmdbService');
const Movie = require('./src/models/Movie');

const HOUR = 3600 * 1000;
const logError = (tag) => (err) => console.error(`[${tag}] failed:`, err.message);

async function fillSchedule() {
  const created = await schedule.fillSchedule();
  if (created) console.log(`[schedule] Added ${created} showtimes (next ${config.autoScheduleDays} days).`);
}

/** Imports from TMDB unless the last import is more recent than TMDB_SYNC_HOURS (restarts don't re-import). */
async function syncTmdb({ force = false } = {}) {
  if (!force) {
    const last = await Movie.findOne({ tmdbId: { $type: 'number' } }).sort({ updatedAt: -1 }).select('updatedAt');
    if (last && Date.now() - last.updatedAt.getTime() < config.tmdb.syncHours * HOUR) return;
  }
  const r = await tmdb.importMovies();
  console.log(`[tmdb] ${r.created} new, ${r.updated} updated, ${r.skipped} skipped (${r.nowPlaying} now playing, ${r.upcoming} upcoming in ${config.tmdb.region}).`);
  if (r.created) {
    const s = await schedule.rebuildSchedule();
    console.log(`[schedule] Rebuilt: ${s.removed} removed, ${s.created} added.`);
  }
}

async function start() {
  try {
    validateConfig();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  for (const w of configWarnings()) console.warn(`[config] WARNING: ${w}`);

  await connectDB(config.mongodbUri);
  console.log('[db] Connected to MongoDB');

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
    console.log('[tmdb] TMDB_API_KEY not set: using the movies already in the database (see README to import real ones).');
  }

  server.listen(config.port, () => {
    console.log(`[server] FilmFlex API on http://localhost:${config.port}/api (${config.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    timers.forEach(clearInterval);
    socketService.close();
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('[server] Failed to start:', err.message);
  process.exit(1);
});
