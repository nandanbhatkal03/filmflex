const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const env = process.env;
const NODE_ENV = env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

const bool = (v, dflt = false) => (v === undefined || v === '' ? dflt : /^(1|true|yes)$/i.test(v));

const config = {
  nodeEnv: NODE_ENV,
  isProd,
  isTest,
  port: parseInt(env.PORT, 10) || 5000,
  mongodbUri: env.MONGODB_URI,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  frontendUrls: (env.FRONTEND_URL || 'http://localhost:8080')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  admin: {
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME || 'FlimFlex Admin',
  },
  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
  },
  email: {
    // ethereal (default outside production) | gmail | smtp | none
    provider: (env.EMAIL_PROVIDER || (isProd ? 'smtp' : 'ethereal')).toLowerCase(),
    host: env.EMAIL_HOST,
    port: parseInt(env.EMAIL_PORT, 10) || 587,
    user: env.EMAIL_USER,
    password: env.EMAIL_PASSWORD,
    from: env.EMAIL_FROM || 'FlimFlex <no-reply@flimflex.local>',
  },
  seatLockMinutes: 5,
  cancellationCutoffHours: 2,
  convenienceFeePercent: 5,
  utcOffsetMinutes: 330, // Showtime dates and times are India Standard Time (no DST)
  sweepIntervalMs: parseInt(env.SWEEP_INTERVAL_MS, 10) || 30_000,
  rateLimitEnabled: !isTest && bool(env.RATE_LIMIT, true),
};

/** Fails fast on configuration that would make the server unsafe or useless. */
function validateConfig({ requireDb = true } = {}) {
  const errors = [];
  if (requireDb && !config.mongodbUri) errors.push('MONGODB_URI is required (see backend/.env.example).');
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    errors.push('JWT_SECRET is required and must be at least 32 characters.');
  }
  if (config.razorpay.keyId.startsWith('rzp_live_')) {
    errors.push('Live Razorpay keys are not allowed. Use test-mode keys (rzp_test_...).');
  }
  if (config.razorpay.keyId && !config.razorpay.keySecret) {
    errors.push('RAZORPAY_KEY_SECRET is required when RAZORPAY_KEY_ID is set.');
  }
  if (bool(env.PAYMENT_MOCK)) {
    errors.push('PAYMENT_MOCK is not supported. Use Razorpay test-mode keys instead.');
  }
  if (errors.length) {
    const err = new Error(`Invalid configuration:\n  - ${errors.join('\n  - ')}`);
    err.isConfigError = true;
    throw err;
  }
}

function configWarnings() {
  const w = [];
  if (!config.razorpay.keyId) {
    w.push('Razorpay keys are missing: payments are disabled (order creation returns 503). Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.');
  }
  const p = config.email.provider;
  if (p === 'none') w.push('EMAIL_PROVIDER=none: no emails will be sent (reset links are logged to the console outside production).');
  if ((p === 'gmail' || p === 'smtp') && (!config.email.user || !config.email.password)) {
    w.push(`EMAIL_PROVIDER=${p} but EMAIL_USER/EMAIL_PASSWORD are missing: emails will fail.`);
  }
  if (p === 'smtp' && !config.email.host) w.push('EMAIL_PROVIDER=smtp but EMAIL_HOST is missing.');
  return w;
}

module.exports = { config, validateConfig, configWarnings };
