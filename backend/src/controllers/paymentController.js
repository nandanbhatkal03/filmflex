const bookingService = require('../services/bookingService');
const { actor } = require('./bookingController');

/** Creates (or reuses) the Razorpay order for a pending booking. The amount comes from the booking. */
async function createRazorpayOrder(req, res) {
  res.json(await bookingService.createOrder(req.body.bookingId, actor(req)));
}

module.exports = { createRazorpayOrder };
