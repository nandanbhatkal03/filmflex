const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const env = process.env;
const NODE_ENV = env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

const intOr = (v, dflt) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : dflt;
};
const bool = (v, dflt = false) => (v === undefined || v === '' ? dflt : /^(1|true|yes)$/i.test(v));

const config = {
  nodeEnv: NODE_ENV,
  isProd,
  isTest,
  port: parseInt(env.PORT, 10) || 5000,
  mongodbUri: env.MONGODB_URI,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  // Session cookies (HttpOnly). Secure is on in production; browsers also accept it on http://localhost.
  // Use COOKIE_SAMESITE=none (with HTTPS) only when the frontend and API are on different sites.
  cookie: {
    secure: bool(env.COOKIE_SECURE, isProd),
    sameSite: (env.COOKIE_SAMESITE || 'lax').toLowerCase(),
  },
  frontendUrls: (env.FRONTEND_URL || 'http://localhost:8080')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  admin: {
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME || 'FilmFlex Admin',
  },
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY || '',
    webhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    publishableKey: env.STRIPE_PUBLISHABLE_KEY || '', // not used by the app; checked only so live keys are refused
  },
  email: {
    // ethereal (default outside production) | gmail | smtp | none
    provider: (env.EMAIL_PROVIDER || (isProd ? 'smtp' : 'ethereal')).toLowerCase(),
    host: env.EMAIL_HOST,
    port: parseInt(env.EMAIL_PORT, 10) || 587,
    user: env.EMAIL_USER,
    password: env.EMAIL_PASSWORD,
    from: env.EMAIL_FROM || 'FilmFlex <no-reply@flimflex.local>',
  },
  seatLockMinutes: 5,
  // Stripe Checkout sessions must live at least 30 minutes. The session is created
  // with this lifetime and closed early by the server when the 5-minute seat hold ends.
  checkoutSessionMinutes: 31,
  cancellationCutoffHours: 2,
  convenienceFeePercent: 5,
  utcOffsetMinutes: 330, // Showtime dates and times are India Standard Time (no DST)
  sweepIntervalMs: parseInt(env.SWEEP_INTERVAL_MS, 10) || 30_000,
  rateLimitEnabled: !isTest && bool(env.RATE_LIMIT, true),
  // Days of shows the server keeps generated ahead (today included). 0 turns the automatic schedule off.
  autoScheduleDays: intOr(env.AUTO_SCHEDULE_DAYS, isTest ? 0 : 7),
  tmdb: {
    // A free TMDB "API Key" (v3) or "API Read Access Token" (v4); see README. Empty = no import.
    apiKey: (env.TMDB_API_KEY || '').trim(),
    region: (env.TMDB_REGION || 'IN').toUpperCase(),
    // How often the server refreshes now-playing / upcoming movies. 0 = only on demand.
    syncHours: intOr(env.TMDB_SYNC_HOURS, 24),
  },
};

/** Fails fast on configuration that would make the server unsafe or useless. */
function validateConfig({ requireDb = true } = {}) {
  const errors = [];
  if (requireDb && !config.mongodbUri) errors.push('MONGODB_URI is required (see backend/.env.example).');
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    errors.push('JWT_SECRET is required and must be at least 32 characters.');
  }
  const { secretKey, publishableKey, webhookSecret } = config.stripe;
  if (/^(sk|rk)_live_/.test(secretKey) || /^pk_live_/.test(publishableKey)) {
    errors.push('Live Stripe keys are not allowed. Use test-mode keys (sk_test_...).');
  } else if (secretKey && !/^(sk|rk)_test_/.test(secretKey)) {
    errors.push('STRIPE_SECRET_KEY must be a test-mode secret key (starts with sk_test_).');
  }
  if (webhookSecret && !webhookSecret.startsWith('whsec_')) {
    errors.push('STRIPE_WEBHOOK_SECRET must start with whsec_ (printed by `stripe listen`, or shown on the webhook endpoint in the Stripe dashboard).');
  }
  if (!['lax', 'strict', 'none'].includes(config.cookie.sameSite)) {
    errors.push('COOKIE_SAMESITE must be lax, strict or none.');
  } else if (config.cookie.sameSite === 'none' && !config.cookie.secure) {
    errors.push('COOKIE_SAMESITE=none requires COOKIE_SECURE=true (browsers reject it otherwise).');
  }
  if (isProd && !config.cookie.secure) errors.push('COOKIE_SECURE must not be false in production.');
  if (bool(env.PAYMENT_MOCK)) {
    errors.push('PAYMENT_MOCK is not supported. Use Stripe test-mode keys instead.');
  }
  for (const legacy of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET']) {
    if (env[legacy]) errors.push(`${legacy} is no longer used: payments now go through Stripe. Remove it from backend/.env.`);
  }
  if (errors.length) {
    const err = new Error(`Invalid configuration:\n  - ${errors.join('\n  - ')}`);
    err.isConfigError = true;
    throw err;
  }
}

function configWarnings() {
  const w = [];
  if (!config.stripe.secretKey) {
    w.push('STRIPE_SECRET_KEY is missing: payments are disabled (checkout returns 503).');
  } else if (!config.stripe.webhookSecret) {
    w.push('STRIPE_WEBHOOK_SECRET is missing: payments are disabled, because bookings can only be confirmed by the signed webhook. Run `stripe listen --forward-to localhost:5000/api/payments/stripe/webhook` and copy the whsec_ value it prints.');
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
