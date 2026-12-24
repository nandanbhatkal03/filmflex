// Test environment must be set before any app module reads the config.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.EMAIL_PROVIDER = 'none';
process.env.RAZORPAY_KEY_ID = 'rzp_test_fakekey';
process.env.RAZORPAY_KEY_SECRET = 'fake_secret_for_tests';
delete process.env.MONGODB_URI;

const crypto = require('crypto');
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

const SECRET = 'fake_secret_for_tests';

/** In-memory stand-in for the Razorpay SDK: orders, payments, captures and refunds. */
function createFakeRazorpay() {
  let n = 0;
  const fake = {
    orders: new Map(),
    payments: new Map(),
    refunds: [],
    failRefunds: false,
  };
  fake.client = {
    orders: {
      create: async ({ amount, currency, receipt }) => {
        const order = { id: `order_${++n}`, amount, currency, receipt, status: 'created' };
        fake.orders.set(order.id, order);
        return order;
      },
    },
    payments: {
      fetch: async (id) => {
        const p = fake.payments.get(id);
        if (!p) {
          const err = new Error('not found');
          err.statusCode = 400;
          throw err;
        }
        return { ...p };
      },
      capture: async (id) => {
        const p = fake.payments.get(id);
        p.status = 'captured';
        return { ...p };
      },
      refund: async (id, { amount }) => {
        if (fake.failRefunds) throw Object.assign(new Error('refund failed'), { error: { description: 'refund failed' } });
        const r = { id: `rfnd_${++n}`, payment_id: id, amount, status: 'processed' };
        fake.refunds.push(r);
        return r;
      },
    },
  };
  /** Simulates the customer paying an order in Razorpay Checkout; returns what the browser would get. */
  fake.pay = (orderId, { amount, status = 'captured', currency = 'INR' } = {}) => {
    const order = fake.orders.get(orderId);
    const paymentId = `pay_${++n}`;
    fake.payments.set(paymentId, { id: paymentId, order_id: orderId, amount: amount ?? order.amount, currency, status });
    return { paymentId, orderId, signature: sign(orderId, paymentId) };
  };
  return fake;
}

function sign(orderId, paymentId, secret = SECRET) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

async function startTestServer() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
  const app = createApp();
  const razorpay = createFakeRazorpay();
  payments.setClientForTests(razorpay.client, SECRET);
  return {
    app,
    razorpay,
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

let userCounter = 0;
async function registerUser(api, overrides = {}) {
  const body = { name: 'Test User', email: `user${++userCounter}_${Date.now()}@example.com`, password: 'secret123', ...overrides };
  const res = await api().post('/api/users').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { ...res.body, password: body.password, auth: { Authorization: `Bearer ${res.body.token}` } };
}

async function createAdmin(api) {
  const email = `admin${++userCounter}@example.com`;
  await User.create({ name: 'Admin', email, password: 'adminpass123', role: 'admin' });
  const res = await api().post('/api/users/admin/login').send({ email, password: 'adminpass123' });
  return { ...res.body, auth: { Authorization: `Bearer ${res.body.token}` } };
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

/** lock → pending booking → order. Returns everything a payment test needs. */
async function startCheckout(api, user, showtimeId, seats, extra = {}) {
  const lock = await api().post(`/api/showtimes/${showtimeId}/lock-seats`).set(user.auth).send({ seats });
  if (lock.status !== 200) throw new Error(`lock failed: ${lock.status} ${JSON.stringify(lock.body)}`);
  const pending = await api().post('/api/bookings/pending').set(user.auth).send({ showtimeId, seats, customerDetails: customer, ...extra });
  if (pending.status !== 201) throw new Error(`pending failed: ${pending.status} ${JSON.stringify(pending.body)}`);
  const order = await api().post('/api/payments/razorpay/order').set(user.auth).send({ bookingId: pending.body.bookingId, amount: 1 });
  if (order.status !== 200) throw new Error(`order failed: ${order.status} ${JSON.stringify(order.body)}`);
  return { booking: pending.body, order: order.body };
}

module.exports = {
  startTestServer,
  registerUser,
  createAdmin,
  createShowtime,
  moveShowtimeTo,
  startCheckout,
  customer,
  sign,
  Promo,
  Showtime,
};
