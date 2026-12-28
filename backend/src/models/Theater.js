const mongoose = require('mongoose');

const theaterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    address: { type: String, default: '' },
    description: { type: String, default: '' },
    screens: { type: Number, required: true, min: 1, max: 50 },
    totalSeats: { type: Number, required: true, min: 1, max: 100000 },
    status: { type: String, enum: ['active', 'maintenance', 'closed'], default: 'active' },
    amenities: { type: [String], default: [] },
    features: { type: [String], default: [] },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    imageUrl: { type: String, default: '' },
    heroImageUrl: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    website: { type: String, default: '' },
    openHours: {
      weekday: { type: String, default: '' },
      weekend: { type: String, default: '' },
    },
    distance: { type: String, default: '' },
    established: { type: String, default: '' },
    seatingTypes: { type: [String], default: [] },
    // Standard ticket price (INR) used by the automatic schedule; matinee, evening and weekend prices derive from it.
    basePrice: { type: Number, min: 0, max: 100000, default: 250 },
  },
  { timestamps: true }
);

theaterSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Theater', theaterSchema);
