const mongoose = require('mongoose');
const { config } = require('../config/env');

const DEFAULTS = Object.freeze({
  siteName: 'FilmFlex',
  siteDescription: 'Your premier movie ticket booking service',
  contactEmail: 'contact@flimflex.local',
  supportPhone: '',
  featureToggles: {
    onlineBooking: true,
    guestCheckout: false,
    showTrailers: true,
    reviewsEnabled: true,
    membershipProgram: true,
    specialOffers: true,
    automaticEmails: true,
  },
  notificationSettings: {
    bookingConfirmations: true,
    reminders: true,
    specialOffers: false,
    newsletters: false,
    systemUpdates: true,
  },
  emailSettings: {
    senderEmail: 'no-reply@flimflex.local',
    emailFooter: '© FilmFlex - Your premier movie ticket booking service.',
  },
  paymentSettings: {
    currency: 'INR',
  },
});

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    siteName: String,
    siteDescription: String,
    contactEmail: String,
    supportPhone: String,
    featureToggles: {
      onlineBooking: Boolean,
      guestCheckout: Boolean,
      showTrailers: Boolean,
      reviewsEnabled: Boolean,
      membershipProgram: Boolean,
      specialOffers: Boolean,
      automaticEmails: Boolean,
    },
    notificationSettings: {
      bookingConfirmations: Boolean,
      reminders: Boolean,
      specialOffers: Boolean,
      newsletters: Boolean,
      systemUpdates: Boolean,
    },
    emailSettings: { senderEmail: String, emailFooter: String },
    paymentSettings: { currency: String },
  },
  { timestamps: true }
);

settingsSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret._id;
    delete ret.__v;
    delete ret.key;
    // The fee is fixed in code so every screen and the server agree on it.
    ret.paymentSettings = {
      ...(ret.paymentSettings || {}),
      convenienceFeePercent: config.convenienceFeePercent,
    };
    return ret;
  },
});

settingsSchema.statics.DEFAULTS = DEFAULTS;

settingsSchema.statics.getSingleton = async function getSingleton() {
  return this.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global', ...JSON.parse(JSON.stringify(DEFAULTS)) } },
    { upsert: true, returnDocument: 'after' }
  );
};

module.exports = mongoose.model('Settings', settingsSchema);
