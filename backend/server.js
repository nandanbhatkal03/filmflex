const http = require('http');
const { config, validateConfig, configWarnings } = require('./src/config/env');
const { connectDB, disconnectDB } = require('./src/config/db');
const { createApp } = require('./src/app');
const socketService = require('./src/services/socketService');
const { sweepExpired } = require('./src/services/seatService');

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
    sweepExpired().catch((err) => console.error('[seats] sweep failed:', err.message));
  }, config.sweepIntervalMs);

  server.listen(config.port, () => {
    console.log(`[server] FlimFlex API on http://localhost:${config.port}/api (${config.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    clearInterval(sweeper);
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
