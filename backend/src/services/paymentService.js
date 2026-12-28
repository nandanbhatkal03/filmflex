const Stripe = require('stripe');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');
const log = require('../utils/logger').forArea('payment');

/**
 * Thin wrapper around the Stripe SDK (test mode only; live keys are refused at
 * startup). Tests swap the API client with setClientForTests(); webhook
 * signatures are always checked with the real Stripe library. There is no
 * runtime payment mock.
 */
let client = null;
let webhookSecretOverride = null;

function getClient() {
  if (client) return client;
  if (!config.stripe.secretKey) return null;
  client = new Stripe(config.stripe.secretKey, { maxNetworkRetries: 2, appInfo: { name: 'FilmFlex' } });
  return client;
}

const webhookSecret = () => webhookSecretOverride ?? config.stripe.webhookSecret;

// Signature checks need no API key or network access; any Stripe instance will do.
let verifier = null;
const webhooks = () => (verifier ||= new Stripe('sk_test_signature_verification_only')).webhooks;

/** Payments are enabled only when bookings can be confirmed, i.e. the webhook secret is set too. */
const isConfigured = () => Boolean(getClient() && webhookSecret());

function status() {
  if (!getClient()) return 'missing STRIPE_SECRET_KEY';
  if (!webhookSecret()) return 'missing STRIPE_WEBHOOK_SECRET';
  return 'configured (test mode)';
}

function requireClient() {
  const c = getClient();
  if (!c) {
    throw ApiError.unavailable('Payments are not configured on this server: set STRIPE_SECRET_KEY (Stripe test mode).');
  }
  if (!webhookSecret()) {
    throw ApiError.unavailable(
      'Payments are not configured on this server: set STRIPE_WEBHOOK_SECRET so payments can be confirmed (see README, "Stripe").'
    );
  }
  return c;
}

function gatewayError(err, action) {
  log.error({ err }, `${action} failed`);
  return new ApiError(502, `Payment gateway error while trying to ${action}. Please try again.`);
}

/**
 * Creates a Stripe Checkout session for a pending booking. The amount is the
 * booking's server-side total; nothing comes from the client.
 */
async function createCheckoutSession({ booking, movieTitle, successUrl, cancelUrl, expiresAt }) {
  const c = requireClient();
  const amountPaise = booking.totalAmount * 100;
  const seatCount = booking.seats.length;
  try {
    return await c.checkout.sessions.create({
      mode: 'payment',
      allowed_payment_method_types: ['card'], // card results are immediate; no delayed payment methods
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'inr',
            unit_amount: amountPaise,
            product_data: {
              name: `${movieTitle}: ${seatCount} ticket${seatCount === 1 ? '' : 's'}`,
              description: `Seats ${booking.seats.join(', ')}. Includes the 5% convenience fee${booking.discount ? ` and a ₹${booking.discount} discount` : ''}.`,
            },
          },
        },
      ],
      customer_email: booking.customerEmail,
      client_reference_id: String(booking._id),
      metadata: { bookingId: String(booking._id), confirmationCode: booking.confirmationCode },
      payment_intent_data: {
        metadata: { bookingId: String(booking._id), confirmationCode: booking.confirmationCode },
        description: `FilmFlex booking ${booking.confirmationCode}`,
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
      expires_at: Math.floor(expiresAt.getTime() / 1000),
    });
  } catch (err) {
    throw gatewayError(err, 'start the payment');
  }
}

/**
 * Closes an open Checkout session so it can no longer be paid. Returns the
 * session's final status: 'expired' when closed, or 'complete' if the customer
 * had already paid (the webhook then decides what happens). Never throws.
 */
async function expireCheckoutSession(sessionId) {
  const c = getClient();
  if (!c || !sessionId) return 'unknown';
  try {
    const s = await c.checkout.sessions.expire(sessionId);
    return s.status;
  } catch (err) {
    // Expiring a session that is already complete or expired fails; report its real state.
    try {
      const s = await c.checkout.sessions.retrieve(sessionId);
      return s.status;
    } catch (err2) {
      log.error({ session: sessionId, err, retrieveError: err2.message }, 'could not expire or retrieve a checkout session');
      return 'unknown';
    }
  }
}

/** Verifies the Stripe-Signature header against the raw request body. Throws on failure. */
function constructEvent(rawBody, signature) {
  const secret = webhookSecret();
  if (!secret) throw ApiError.unavailable('STRIPE_WEBHOOK_SECRET is not set.');
  if (!signature) throw ApiError.badRequest('Missing Stripe-Signature header');
  try {
    return webhooks().constructEvent(rawBody, signature, secret);
  } catch (err) {
    throw ApiError.badRequest(`Webhook signature verification failed: ${err.message}`);
  }
}

const REFUND_STATUS = { succeeded: 'processed', pending: 'requested', requires_action: 'requested', failed: 'failed', canceled: 'failed' };
const mapRefundStatus = (s) => REFUND_STATUS[s] || 'requested';

/**
 * Requests a full refund of a payment. The idempotency key makes a repeated
 * request (retries, duplicate webhooks) return the same refund instead of a
 * second one. Returns { status, refundId?, error? }; never throws.
 */
async function refundPayment(paymentIntentId, amountPaise, { bookingId, reason }) {
  try {
    const c = getClient();
    if (!c) throw new Error('STRIPE_SECRET_KEY is not set');
    if (!paymentIntentId) throw new Error('no payment to refund');
    const r = await c.refunds.create(
      { payment_intent: paymentIntentId, amount: amountPaise, metadata: { bookingId, reason } },
      { idempotencyKey: `refund-${bookingId}-${paymentIntentId}` }
    );
    return { status: mapRefundStatus(r.status), refundId: r.id };
  } catch (err) {
    log.error({ paymentIntent: paymentIntentId, err }, 'refund failed');
    return { status: 'failed', error: err.message };
  }
}

module.exports = {
  isConfigured,
  assertConfigured: () => {
    requireClient();
  },
  status,
  createCheckoutSession,
  expireCheckoutSession,
  constructEvent,
  refundPayment,
  mapRefundStatus,
  setClientForTests(fake, testWebhookSecret) {
    client = fake;
    webhookSecretOverride = testWebhookSecret ?? null;
  },
  /** For tests: signs a payload the way Stripe does, using the real library. */
  signForTests(payload, secret) {
    return webhooks().generateTestHeaderString({ payload, secret });
  },
};
