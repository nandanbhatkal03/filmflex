const crypto = require('crypto');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');
const { safeEqual } = require('../utils/tokens');

/**
 * Thin wrapper around the Razorpay SDK. Tests replace the client with
 * setClientForTests(); there is no runtime mock.
 */
let client = null;
let secretOverride = null;

function getClient() {
  if (client) return client;
  if (!config.razorpay.keyId || !config.razorpay.keySecret) return null;
  const Razorpay = require('razorpay');
  client = new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret });
  return client;
}

const secret = () => secretOverride ?? config.razorpay.keySecret;
const isConfigured = () => Boolean(getClient() && secret());

function requireClient() {
  const c = getClient();
  if (!c || !secret()) {
    throw ApiError.unavailable(
      'Payments are not configured on this server: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (Razorpay test mode).'
    );
  }
  return c;
}

/** Razorpay SDK errors carry { statusCode, error: { description } }. */
function gatewayError(err, action) {
  const desc = err && err.error && err.error.description;
  console.error(`[payment] ${action} failed:`, desc || err.message || err);
  return new ApiError(502, `Payment gateway error while trying to ${action}. Please try again.`);
}

async function createOrder({ amountPaise, receipt, notes }) {
  const c = requireClient();
  try {
    return await c.orders.create({ amount: amountPaise, currency: 'INR', receipt, notes });
  } catch (err) {
    throw gatewayError(err, 'create the payment order');
  }
}

function verifySignature(orderId, paymentId, signature) {
  if (!orderId || !paymentId || !signature || !secret()) return false;
  const expected = crypto.createHmac('sha256', secret()).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

async function fetchPayment(paymentId) {
  const c = requireClient();
  try {
    return await c.payments.fetch(paymentId);
  } catch (err) {
    if (err && err.statusCode === 400) return null; // unknown payment id
    throw gatewayError(err, 'verify the payment');
  }
}

async function capturePayment(paymentId, amountPaise) {
  const c = requireClient();
  try {
    return await c.payments.capture(paymentId, amountPaise, 'INR');
  } catch (err) {
    throw gatewayError(err, 'capture the payment');
  }
}

/** Requests a full refund. Returns { status, refundId?, error? }; never throws. */
async function refundPayment(paymentId, amountPaise, notes) {
  try {
    const c = requireClient();
    const r = await c.payments.refund(paymentId, { amount: amountPaise, speed: 'normal', notes });
    return { status: r.status === 'processed' ? 'processed' : 'requested', refundId: r.id };
  } catch (err) {
    const desc = (err && err.error && err.error.description) || err.message;
    console.error(`[payment] refund for ${paymentId} failed: ${desc}`);
    return { status: 'failed', error: desc };
  }
}

module.exports = {
  isConfigured,
  keyId: () => config.razorpay.keyId,
  createOrder,
  verifySignature,
  fetchPayment,
  capturePayment,
  refundPayment,
  setClientForTests(fake, testSecret) {
    client = fake;
    secretOverride = testSecret ?? null;
  },
};
