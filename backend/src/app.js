const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { csrfProtection, ensureCsrf } = require('./utils/session');
const rejectOperatorKeys = require('./middleware/rejectOperatorKeys');
const { PAGINATION_HEADERS } = require('./utils/paginate');
const mongoose = require('mongoose');
const { config } = require('./config/env');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const payments = require('./services/paymentService');
const { stripeWebhook } = require('./controllers/paymentController');
const pinoHttp = require('pino-http');
const { logger, requestId } = require('./utils/logger');

/** Health probes run every few seconds; logging each one would drown the real traffic. */
const PROBES = new Set(['/api/health', '/api/health/live', '/api/health/ready']);

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // One log line per request (method, path, status, time) with an id that is also sent back
  // as X-Request-Id; everything logged during the request through req.log carries that id.
  app.use(
    pinoHttp({
      logger,
      genReqId: requestId,
      autoLogging: { ignore: (req) => PROBES.has(req.url.split('?')[0]) },
      customSuccessMessage: (req, res) => `${req.method} ${req.originalUrl || req.url} ${res.statusCode}`,
      customErrorMessage: (req, res) => `${req.method} ${req.originalUrl || req.url} ${res.statusCode}`,
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    })
  );
  // credentials: the browser sends the session cookies; only FRONTEND_URL origins are allowed.
  // exposedHeaders: lets the frontend read the pagination headers of list responses.
  app.use(cors({ origin: config.frontendUrls, credentials: true, exposedHeaders: PAGINATION_HEADERS }));
  app.use(cookieParser());
  // Stripe signs the exact bytes it sends, so the webhook gets the raw body. Not rate limited:
  // Stripe retries on failure and every request is signature-checked.
  app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), stripeWebhook);
  app.use(express.json({ limit: '100kb' }));
  app.use(rejectOperatorKeys);
  app.use(csrfProtection);

  // Liveness: the process is up and serving (a container orchestrator restarts it otherwise).
  app.get('/api/health/live', (_req, res) => res.json({ status: 'ok', uptime: Math.round(process.uptime()) }));
  // Readiness: it can do real work, i.e. MongoDB is reachable. 503 takes it out of rotation.
  app.get('/api/health/ready', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not ready', db: ready ? 'connected' : 'disconnected' });
  });
  // Summary for people and uptime monitors: 503 while MongoDB is unreachable.
  app.get('/api/health', (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({
      status: dbUp ? 'ok' : 'unavailable',
      db: dbUp ? 'connected' : 'disconnected',
      stripe: payments.status(),
      email: config.email.provider,
    });
  });

  app.get('/api/csrf', (req, res) => res.json({ csrfToken: ensureCsrf(req, res) }));
  app.use('/api', apiLimiter, routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
