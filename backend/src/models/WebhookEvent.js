const mongoose = require('mongoose');

/**
 * One document per Stripe event id. Stripe delivers events at least once and
 * may repeat them; inserting the id first makes each event run once. A failed
 * run deletes its record so Stripe's retry can process it again.
 */
const webhookEventSchema = new mongoose.Schema(
  {
    _id: { type: String }, // Stripe event id (evt_...)
    type: { type: String, required: true },
    status: { type: String, enum: ['processing', 'done'], default: 'processing' },
    outcome: { type: String },
  },
  { timestamps: true }
);

// Keep 30 days of history; Stripe stops retrying an event after 3 days.
webhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });

module.exports = mongoose.model('WebhookEvent', webhookEventSchema);
