const mongoose = require('mongoose');

const movieSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, maxlength: 5000 },
    posterUrl: { type: String, required: true },
    backdropUrl: { type: String, default: '' },
    duration: { type: String, required: true }, // display form, e.g. "2h 49m"
    durationMinutes: { type: Number, required: true, min: 1, max: 1000 },
    genre: { type: [String], default: [] },
    releaseDate: { type: Date, required: true },
    status: { type: String, enum: ['active', 'upcoming', 'archived'], default: 'upcoming' },
    // Display only ("₹350"). Never used to charge anyone: ticket prices come from the showtime.
    price: { type: String, default: '' },
    director: { type: String, default: '' },
    cast: { type: [String], default: [] },
    rating: { type: Number, min: 0, max: 10, default: 0 },
    trailer: { type: String, default: '' },
    isFeatured: { type: Boolean, default: false },
    // Set for movies imported from TMDB (services/tmdbService.js); re-imports update the same record.
    tmdbId: { type: Number },
  },
  { timestamps: true }
);

movieSchema.index({ status: 1, genre: 1 });
movieSchema.index({ isFeatured: 1 });
movieSchema.index({ tmdbId: 1 }, { unique: true, partialFilterExpression: { tmdbId: { $type: 'number' } } });

movieSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Movie', movieSchema);
