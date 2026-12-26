const mongoose = require('mongoose');

const promoSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    // discount: percentage off tickets; bogo: every second ticket free;
    // combo/upgrade: redeemed at the theater, no online price effect.
    type: { type: String, enum: ['discount', 'bogo', 'combo', 'upgrade'], required: true },
    discount: { type: Number, default: 0, min: 0, max: 100 },
    validUntil: { type: Date, default: null }, // null = ongoing
    active: { type: Boolean, default: true },
    daysOfWeek: { type: [Number], default: [] }, // 0 = Sunday; checked against the showtime date
    beforeHour: { type: Number, default: null }, // show must start before this hour (IST)
    minSeats: { type: Number, default: 1 },
    membersOnly: { type: Boolean, default: false }, // requires a logged-in account
    note: { type: String, default: '' }, // shown to the customer, e.g. "Student ID checked at entry"
  },
  { timestamps: true }
);

promoSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Promo', promoSchema);
