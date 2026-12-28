const bookingService = require('../services/bookingService');
const ApiError = require('../utils/ApiError');
const Booking = require('../models/Booking');
const { sendPage } = require('../utils/paginate');

/** The caller: a logged-in user, or a guest identified by X-Guest-Token. */
function actor(req) {
  if (req.user) return { user: req.user };
  const guestToken = req.get('x-guest-token');
  if (guestToken) return { guestToken };
  throw ApiError.unauthorized('Not authorized, no token');
}

async function listMine(req, res) {
  await sendPage(req, res, {
    model: Booking,
    filter: bookingService.paidBookingsFilter(req.user),
    query: bookingService.listForUserQuery(req.user),
    defaultLimit: 50,
    maxLimit: 100,
  });
}

async function quote(req, res) {
  res.json(await bookingService.quote(req.body, { user: req.user }));
}

async function createPending(req, res) {
  res.status(201).json(await bookingService.createPending(req.body, { user: req.user }));
}

async function createGuest(req, res) {
  if (req.user) return createPending(req, res); // logged in: a normal booking
  if (!req.body.holdToken) throw ApiError.badRequest('holdToken from lock-seats is required for guest bookings');
  res.status(201).json(await bookingService.createPending(req.body, { holdToken: req.body.holdToken }));
}

async function cancelPending(req, res) {
  res.json(await bookingService.cancelPending(req.params.id, actor(req)));
}

async function cancel(req, res) {
  res.json(await bookingService.cancel(req.params.id, { user: req.user }));
}

async function getById(req, res) {
  const booking = await bookingService.loadForActor(req.params.id, { user: req.user });
  res.json((await bookingService.populate(booking.constructor.findById(booking._id))).toJSON());
}

async function byCode(req, res) {
  res.json(await bookingService.byConfirmationCode(req.params.code, { user: req.user }));
}

module.exports = { listMine, quote, createPending, createGuest, cancelPending, cancel, getById, byCode, actor };
