const Theater = require('../models/Theater');
const { sendPage } = require('../utils/paginate');
const Showtime = require('../models/Showtime');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const { escapeRegex } = require('../utils/format');
const { localDateString } = require('../utils/time');
const { groupByMovie } = require('./showtimeController');
const socket = require('../services/socketService');

async function listTheaters(req, res) {
  const q = req.validQuery;
  const filter = {};
  if (q.status) filter.status = q.status;
  if (q.search) {
    const rx = { $regex: escapeRegex(q.search), $options: 'i' };
    filter.$or = [{ name: rx }, { location: rx }];
  }
  await sendPage(req, res, { model: Theater, filter, query: Theater.find(filter).sort({ name: 1, _id: 1 }), defaultLimit: 100, maxLimit: 100 });
}

async function getTheater(req, res) {
  const theater = await Theater.findById(req.params.id);
  if (!theater) throw ApiError.notFound('Theater not found');
  res.json(theater);
}

async function theaterShowtimes(req, res) {
  const theater = await Theater.findById(req.params.id);
  if (!theater) throw ApiError.notFound('Theater not found');
  const date = req.validQuery.date || localDateString();
  const showtimes = await Showtime.find({ theaterId: theater._id, date, status: { $ne: 'cancelled' }, startsAt: { $gt: new Date() } })
    .sort({ startsAt: 1 })
    .populate('movieId', 'title posterUrl duration durationMinutes genre rating');
  res.json(groupByMovie(showtimes));
}

async function createTheater(req, res) {
  const theater = await Theater.create(req.body);
  socket.catalogChanged('theater', 'created', theater._id);
  res.status(201).json(theater);
}

async function updateTheater(req, res) {
  const theater = await Theater.findById(req.params.id);
  if (!theater) throw ApiError.notFound('Theater not found');
  if (req.body.screens !== undefined && req.body.screens < theater.screens) {
    const used = await Showtime.exists({
      theaterId: theater._id,
      startsAt: { $gt: new Date() },
      status: { $ne: 'cancelled' },
      $expr: { $gt: [{ $toInt: '$screen' }, req.body.screens] },
    });
    if (used) throw ApiError.conflict('Upcoming showtimes use a screen you are removing. Move or cancel them first.');
  }
  theater.set(req.body);
  await theater.save();
  socket.catalogChanged('theater', 'updated', theater._id);
  res.json(theater);
}

async function deleteTheater(req, res) {
  const theater = await Theater.findById(req.params.id);
  if (!theater) throw ApiError.notFound('Theater not found');
  const showtimeIds = await Showtime.find({ theaterId: theater._id }).distinct('_id');
  if (await Booking.exists({ showtimeId: { $in: showtimeIds } })) {
    throw ApiError.conflict('This theater has bookings. Set its status to "closed" instead of deleting it.');
  }
  await Showtime.deleteMany({ theaterId: theater._id });
  await theater.deleteOne();
  socket.catalogChanged('theater', 'deleted', theater._id);
  res.json({ message: 'Theater deleted', _id: theater._id });
}

module.exports = { listTheaters, getTheater, theaterShowtimes, createTheater, updateTheater, deleteTheater };
