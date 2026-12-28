const bookingService = require('../services/bookingService');
const payments = require('../services/paymentService');
const { actor } = require('./bookingController');

/** Starts Stripe Checkout for a pending booking. The amount comes from the booking. */
async function createCheckoutSession(req, res) {
  res.json(await bookingService.createCheckout(req.body.bookingId, actor(req)));
}

/**
 * Stripe webhook. Needs the raw request body (mounted before express.json) so
 * the signature can be checked. Only this endpoint confirms bookings.
 */
async function stripeWebhook(req, res) {
  const event = payments.constructEvent(req.body, req.get('stripe-signature'));
  const result = await bookingService.handleStripeEvent(event);
  if (result.outcome !== 'duplicate') req.log.info({ event: event.id, type: event.type, outcome: result.outcome }, 'stripe webhook handled');
  res.json({ received: true, ...result });
}

module.exports = { createCheckoutSession, stripeWebhook };
