const { config } = require('../config/env');
const Promo = require('../models/Promo');
const Settings = require('../models/Settings');
const ApiError = require('../utils/ApiError');
const { dayOfWeek, parseTimeToMinutes } = require('../utils/time');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Checks a promo code against a showtime and seat count.
 * Returns { promo, discount } or throws 400 with a reason the customer can act on.
 */
async function applyPromo(code, { showtime, seatCount, subtotal, isMember }) {
  const settings = await Settings.getSingleton();
  if (!settings.featureToggles.specialOffers) throw ApiError.badRequest('Offers are currently disabled.');

  const promo = await Promo.findOne({ code: String(code).trim().toUpperCase() });
  if (!promo || !promo.active) throw ApiError.badRequest('This promo code is not valid.');
  if (promo.validUntil && promo.validUntil < new Date()) throw ApiError.badRequest('This promo code has expired.');
  if (promo.type === 'combo' || promo.type === 'upgrade') {
    throw ApiError.badRequest('This offer is redeemed at the theater, not online.');
  }
  if (promo.membersOnly && !isMember) throw ApiError.badRequest('This offer is for logged-in members only.');
  if (seatCount < promo.minSeats) throw ApiError.badRequest(`This offer needs at least ${promo.minSeats} tickets.`);
  if (promo.daysOfWeek.length && !promo.daysOfWeek.includes(dayOfWeek(showtime.date))) {
    const days = promo.daysOfWeek.map((d) => DAY_NAMES[d]).join(', ');
    throw ApiError.badRequest(`This offer is only valid for shows on ${days}.`);
  }
  if (promo.beforeHour !== null && promo.beforeHour !== undefined) {
    const mins = parseTimeToMinutes(showtime.time);
    if (mins === null || mins >= promo.beforeHour * 60) {
      throw ApiError.badRequest(`This offer is only valid for shows starting before ${promo.beforeHour % 12 || 12} ${promo.beforeHour < 12 ? 'AM' : 'PM'}.`);
    }
  }

  let discount = 0;
  if (promo.type === 'discount') discount = Math.floor((subtotal * promo.discount) / 100);
  if (promo.type === 'bogo') discount = Math.floor(seatCount / 2) * showtime.price; // every 2nd ticket free
  return { promo, discount: Math.min(discount, subtotal) };
}

/**
 * The only place a price is calculated. The client never supplies amounts.
 *   subtotal = seats × showtime price
 *   fee      = round(subtotal × 5%)
 *   total    = subtotal + fee − discount
 */
async function quote({ showtime, seatCount, promoCode, isMember }) {
  const ticketPrice = showtime.price;
  const subtotal = seatCount * ticketPrice;
  let discount = 0;
  let promo = null;
  if (promoCode) {
    ({ promo, discount } = await applyPromo(promoCode, { showtime, seatCount, subtotal, isMember }));
  }
  const convenienceFee = Math.round((subtotal * config.convenienceFeePercent) / 100);
  return {
    ticketPrice,
    seatCount,
    subtotal,
    convenienceFeePercent: config.convenienceFeePercent,
    convenienceFee,
    discount,
    promoCode: promo ? promo.code : null,
    promoTitle: promo ? promo.title : null,
    promoNote: promo ? promo.note || null : null,
    totalAmount: subtotal + convenienceFee - discount,
    currency: 'INR',
  };
}

module.exports = { quote, applyPromo };
