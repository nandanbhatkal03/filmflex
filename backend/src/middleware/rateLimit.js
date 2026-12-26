const { rateLimit } = require('express-rate-limit');
const { config } = require('../config/env');

const passthrough = (_req, _res, next) => next();

function limiter(options) {
  if (!config.rateLimitEnabled) return passthrough;
  return rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many requests, please try again later.' },
    ...options,
  });
}

module.exports = {
  authLimiter: limiter({ windowMs: 15 * 60 * 1000, limit: 30 }),
  passwordLimiter: limiter({ windowMs: 15 * 60 * 1000, limit: 10 }),
  apiLimiter: limiter({ windowMs: 60 * 1000, limit: 300 }),
};
