// Test environment must be set before any app module reads the config.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.EMAIL_PROVIDER = 'none';
process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_tests';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret_for_tests';
delete process.env.STRIPE_PUBLISHABLE_KEY;
delete process.env.MONGODB_URI;

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const payments = require('../src/services/paymentService');
const User = require('../src/models/User');
const Movie = require('../src/models/Movie');
const Theater = require('../src/models/Theater');
const Showtime = require('../src/models/Showtime');
const Promo = require('../src/models/Promo');
const { addDays, localDateString, toInstant } = require('../src/utils/time');
const { seatsPerRowFor } = require('../src/services/seatService');

const WEBHOOK_SECRET = 'whsec_test_secret_for_tests';

/**
 * In-memory stand-in for the Stripe API: Checkout sessions and refunds. It
 * enforces the rules the server relies on (only open sessions can be expired,
 * refunds are idempotent by key). Webhook signatures use the real library.
 */
function createFakeStripe() {
  let n = 0;
  const fake = { sessions: new Map(), refunds: [], failRefunds: false, unreachable: false };
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const notFound = (id) => Object.assign(new Error(`No such checkout.session: ${id}`), { statusCode: 404 });
  const offline = () => { if (fake.unreachable) throw Object.assign(new Error('connect ECONNREFUSED'), { type: 'StripeConnectionError' }); };
  const byKey = new Map();

  fake.client = {
    checkout: {
      sessions: {
        create: async (params) => {
          offline();
          const item = params.line_items[0];
          const id = `cs_test_${++n}`;
          const session = {
            id,
            object: 'checkout.session',
            url: `https://checkout.stripe.com/c/pay/${id}`,
            status: 'open',
            payment_status: 'unpaid',
            mode: params.mode,
            currency: item.price_data.currency,
            amount_total: item.price_data.unit_amount * item.quantity,
            metadata: params.metadata,
            client_reference_id: params.client_reference_id,
            expires_at: params.expires_at,
            payment_intent: null,
            livemode: false,
            params,
          };
          fake.sessions.set(id, session);
          return copy(session);
        },
        retrieve: async (id) => {
          offline();
          if (!fake.sessions.has(id)) throw notFound(id);
          return copy(fake.sessions.get(id));
        },
        expire: async (id) => {
          offline();
          const s = fake.sessions.get(id);
          if (!s) throw notFound(id);
          if (s.status !== 'open') throw Object.assign(new Error(`Only Checkout Sessions with a status of open can be expired (status: ${s.status})`), { statusCode: 400 });
          s.status = 'expired';
          return copy(s);
        },
      },
    },
    refunds: {
      create: async (params, opts = {}) => {
        offline();
        if (fake.failRefunds) throw new Error('refund failed');
        if (opts.idempotencyKey && byKey.has(opts.idempotencyKey)) return copy(byKey.get(opts.idempotencyKey));
        const r = { id: `re_${++n}`, object: 'refund', payment_intent: params.payment_intent, amount: params.amount, status: 'succeeded', metadata: params.metadata };
        fake.refunds.push(r);
        if (opts.idempotencyKey) byKey.set(opts.idempotencyKey, r);
        return copy(r);
      },
    },
  };

  /** The customer pays on the Stripe page. Returns the checkout.session.completed event Stripe would send. */
  fake.pay = (sessionId, overrides = {}) => {
    const s = fake.sessions.get(sessionId);
    s.status = 'complete';
    s.payment_status = 'paid';
    s.payment_intent = `pi_test_${++n}`;
    return fake.event('checkout.session.completed', { ...copy(s), ...overrides });
  };
  /** Stripe closes the session (its own expiry, or after expire()). */
  fake.expireEvent = (sessionId) => {
    const s = fake.sessions.get(sessionId);
    if (s.status === 'open') s.status = 'expired';
    return fake.event('checkout.session.expired', copy(s));
  };
  fake.event = (type, object, extra = {}) => ({ id: `evt_test_${++n}`, object: 'event', type, livemode: false, created: Math.floor(Date.now() / 1000), data: { object }, ...extra });
  return fake;
}

/** Posts an event to the webhook with a real Stripe signature. */
function sendWebhook(api, event, { secret = WEBHOOK_SECRET, signature } = {}) {
  const payload = JSON.stringify(event);
  return api()
    .post('/api/payments/stripe/webhook')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', signature ?? payments.signForTests(payload, secret))
    .send(payload);
}

async function startTestServer() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
  const app = createApp();
  const stripe = createFakeStripe();
  payments.setClientForTests(stripe.client, WEBHOOK_SECRET);
  return {
    app,
    stripe,
    api: () => request(app),
    async stop() {
      await mongoose.disconnect();
      await mongo.stop();
    },
    async reset() {
      const cols = await mongoose.connection.db.collections();
      await Promise.all(cols.map((c) => c.deleteMany({})));
    },
  };
}

/** The cookies a response set, as { name: value }. */
function cookiesFrom(res) {
  const out = {};
  for (const c of res.headers['set-cookie'] || []) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    out[pair.slice(0, i)] = decodeURIComponent(pair.slice(i + 1));
  }
  return out;
}

/**
 * The headers a browser would send for this session: the session and CSRF cookies,
 * the CSRF header, and X-Auth-Scope for admin sessions. `token` is the raw session
 * cookie (tests that tamper with it, or open sockets, need it).
 */
function sessionFrom(res, scope = 'user') {
  const cookies = cookiesFrom(res);
  const name = scope === 'admin' ? 'ff_admin' : 'ff_user';
  const token = cookies[name];
  if (!token) throw new Error(`no ${name} cookie in response: ${res.status} ${JSON.stringify(res.body)}`);
  const csrf = cookies.ff_csrf || res.body.csrfToken;
  const auth = { Cookie: `${name}=${token}; ff_csrf=${csrf}`, 'X-CSRF-Token': csrf };
  if (scope === 'admin') auth['X-Auth-Scope'] = 'admin';
  return { token, csrf, auth, cookie: `${name}=${token}` };
}

let userCounter = 0;
async function registerUser(api, overrides = {}) {
  const body = { name: 'Test User', email: `user${++userCounter}_${Date.now()}@example.com`, password: 'secret123', ...overrides };
  const res = await api().post('/api/users').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { ...res.body, password: body.password, ...sessionFrom(res, 'user') };
}

async function createAdmin(api) {
  const email = `admin${++userCounter}@example.com`;
  await User.create({ name: 'Admin', email, password: 'adminpass123', role: 'admin' });
  const res = await api().post('/api/users/admin/login').send({ email, password: 'adminpass123' });
  return { ...res.body, ...sessionFrom(res, 'admin') };
}

/** A movie, an active theater and a showtime `daysAhead` days from today at `time`. */
async function createShowtime({ daysAhead = 3, time = '6:00 PM', price = 200, totalSeats = 50, screen = '1' } = {}) {
  const movie = await Movie.create({
    title: `Movie ${++userCounter}`,
    description: 'A test movie',
    posterUrl: 'https://example.com/p.jpg',
    duration: '2h 0m',
    durationMinutes: 120,
    genre: ['Drama', 'Action'],
    releaseDate: new Date('2024-01-01'),
    status: 'active',
    price: '₹200',
  });
  const theater = await Theater.create({ name: `Theater ${userCounter}`, location: 'Karwar', screens: 4, totalSeats: 500, status: 'active' });
  const date = addDays(localDateString(), daysAhead);
  const showtime = await Showtime.create({
    movieId: movie._id,
    theaterId: theater._id,
    screen,
    date,
    time,
    startsAt: toInstant(date, time),
    price,
    totalSeats,
    seatsPerRow: seatsPerRowFor(totalSeats),
  });
  return { movie, theater, showtime };
}

/** Starts a showtime `hours` from now (for cancellation cutoff tests). */
async function moveShowtimeTo(showtimeId, hoursFromNow) {
  const startsAt = new Date(Date.now() + hoursFromNow * 3600 * 1000);
  await Showtime.updateOne({ _id: showtimeId }, { $set: { startsAt } });
}

const customer = { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210' };

/** lock → pending booking → Stripe Checkout session. Returns everything a payment test needs. */
async function startCheckout(api, user, showtimeId, seats, extra = {}) {
  const lock = await api().post(`/api/showtimes/${showtimeId}/lock-seats`).set(user.auth).send({ seats });
  if (lock.status !== 200) throw new Error(`lock failed: ${lock.status} ${JSON.stringify(lock.body)}`);
  const pending = await api().post('/api/bookings/pending').set(user.auth).send({ showtimeId, seats, customerDetails: customer, ...extra });
  if (pending.status !== 201) throw new Error(`pending failed: ${pending.status} ${JSON.stringify(pending.body)}`);
  const checkout = await api().post('/api/payments/checkout-session').set(user.auth).send({ bookingId: pending.body.bookingId, amount: 1 });
  if (checkout.status !== 200) throw new Error(`checkout failed: ${checkout.status} ${JSON.stringify(checkout.body)}`);
  return { booking: pending.body, checkout: checkout.body };
}

/** Customer pays, Stripe calls the webhook. Returns the webhook response and the event. */
async function payAndNotify(api, fake, sessionId, overrides) {
  const event = fake.pay(sessionId, overrides);
  const res = await sendWebhook(api, event);
  return { res, event };
}

module.exports = {
  cookiesFrom,
  sessionFrom,
  startTestServer,
  registerUser,
  createAdmin,
  createShowtime,
  moveShowtimeTo,
  startCheckout,
  payAndNotify,
  sendWebhook,
  customer,
  WEBHOOK_SECRET,
  Promo,
  Showtime,
};
