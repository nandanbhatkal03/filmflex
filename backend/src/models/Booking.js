const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    confirmationCode: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    guestTokenHash: { type: String, select: false },
    holder: { type: String, required: true }, // the seat-lock holder this booking belongs to
    showtimeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Showtime', required: true },
    movieId: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    theaterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theater', required: true },
    seats: { type: [String], required: true },
    ticketPrice: { type: Number, required: true },
    subtotal: { type: Number, required: true },
    convenienceFee: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    promoCode: { type: String, default: null },
    totalAmount: { type: Number, required: true }, // whole rupees
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled', 'expired'],
      default: 'pending',
    },
    cancelReason: { type: String, default: null },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, required: true },
    paymentMethod: { type: String, default: 'stripe' },
    payment: {
      provider: { type: String },
      sessionId: { type: String }, // Stripe Checkout session
      sessionUrl: { type: String },
      sessionExpiresAt: { type: Date },
      paymentIntentId: { type: String }, // set once, by the webhook, when the payment is verified
      status: { type: String }, // open | paid | expired
      amount: { type: Number }, // paise
      currency: { type: String },
      paidAt: { type: Date },
      // Set by the sweeper when Stripe says the session is paid but no webhook has confirmed it yet.
      awaitingWebhookSince: { type: Date },
    },
    refund: {
      status: { type: String }, // requested | processed | failed
      refundId: { type: String },
      amount: { type: Number }, // paise
      reason: { type: String },
      error: { type: String },
    },
    expiresAt: { type: Date }, // pending bookings only
    confirmedAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);

bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, confirmedAt: 1 });
bookingSchema.index({ showtimeId: 1, status: 1 });
bookingSchema.index({ 'payment.sessionId': 1 }, { unique: true, sparse: true });
bookingSchema.index({ 'payment.paymentIntentId': 1 }, { unique: true, sparse: true });
bookingSchema.index({ 'refund.refundId': 1 }, { sparse: true });
bookingSchema.index({ status: 1, expiresAt: 1 });

bookingSchema.set('toJSON', {
  transform(doc, ret) {
    ret.bookingId = ret._id;
    delete ret.guestTokenHash;
    delete ret.holder;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Booking', bookingSchema);
