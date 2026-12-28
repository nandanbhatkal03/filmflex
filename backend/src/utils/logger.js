/**
 * Structured logging with pino: one JSON object per line in production (ready for any
 * log collector), readable colored lines in development (pino-pretty), silent in tests.
 *
 *   logger.info({ booking: code }, 'refund requested')
 *   req.log.warn(...)   // inside a request: the line carries that request's id
 *
 * Session cookies, CSRF tokens and passwords are redacted wherever they appear.
 */
const crypto = require('node:crypto');
const pino = require('pino');
const { config } = require('../config/env');

const REDACT = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
];

function prettyTransport() {
  if (config.isProd || config.isTest || process.env.LOG_FORMAT === 'json') return undefined;
  try {
    require.resolve('pino-pretty'); // a dev dependency: absent in production images
    return { target: 'pino-pretty', options: { colorize: true, singleLine: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,service,req,res' } };
  } catch {
    return undefined;
  }
}

const logger = pino({
  level: process.env.LOG_LEVEL || (config.isTest ? 'silent' : 'info'),
  base: { service: 'filmflex-api' },
  redact: { paths: REDACT, censor: '[redacted]' },
  transport: prettyTransport(),
});

/** A caller's X-Request-Id is kept when it looks like an id; otherwise a new one is made. */
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,64}$/;
function requestId(req, res) {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
}

/** Child logger for a subsystem, e.g. { area: 'payment' }. One instance per area. */
const areas = new Map();
function forArea(area) {
  if (!areas.has(area)) areas.set(area, logger.child({ area }));
  return areas.get(area);
}

module.exports = { logger, forArea, requestId };
