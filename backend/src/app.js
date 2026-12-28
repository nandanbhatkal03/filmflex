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

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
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

  // 503 while MongoDB is unreachable, so a load balancer or uptime monitor sees the outage.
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
