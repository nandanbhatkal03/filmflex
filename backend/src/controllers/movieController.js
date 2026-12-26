const Movie = require('../models/Movie');
const Showtime = require('../models/Showtime');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const { escapeRegex } = require('../utils/format');
const { formatDuration } = require('../utils/time');
const socket = require('../services/socketService');

const SORTS = {
  rating: { rating: -1, title: 1 },
  releaseDate: { releaseDate: -1 },
  title: { title: 1 },
  newest: { createdAt: -1 },
};

function movieFilter(q) {
  const filter = {};
  if (q.status) filter.status = q.status;
  if (q.genre && q.genre !== 'All') filter.genre = q.genre;
  if (q.search) filter.title = { $regex: escapeRegex(q.search), $options: 'i' };
  if (q.featured === 'true') filter.isFeatured = true;
  return filter;
}

async function listMovies(req, res) {
  const q = req.validQuery;
  const movies = await Movie.find(movieFilter(q)).sort(SORTS[q.sort] || { releaseDate: -1, title: 1 });
  res.json(movies);
}

async function genreList() {
  const genres = await Movie.distinct('genre', { status: { $ne: 'archived' } });
  return ['All', ...genres.filter(Boolean).sort((a, b) => a.localeCompare(b))];
}

async function listGenres(_req, res) {
  res.json(await genreList());
}

async function getMovie(req, res) {
  const movie = await Movie.findById(req.params.id);
  if (!movie) throw ApiError.notFound('Movie not found');
  socket.catalogChanged('movie', 'updated', movie._id);
  res.json(movie);
}

/** Converts validated body fields into model fields. */
function toMovieFields(body) {
  const out = { ...body };
  if (body.duration !== undefined) {
    out.durationMinutes = body.duration;
    out.duration = formatDuration(body.duration);
  }
  if (body.price !== undefined) out.price = `₹${body.price}`;
  return out;
}

async function createMovie(req, res) {
  const movie = await Movie.create(toMovieFields(req.body));
  socket.catalogChanged('movie', 'created', movie._id);
  res.status(201).json(movie);
}

async function updateMovie(req, res) {
  const movie = await Movie.findByIdAndUpdate(req.params.id, toMovieFields(req.body), {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!movie) throw ApiError.notFound('Movie not found');
  res.json(movie);
}

/**
 * Deletes a movie and its showtimes. Refused if any of its showtimes has
 * bookings: customers' tickets and the revenue reports need that history,
 * so the movie should be archived instead.
 */
async function deleteMovie(req, res) {
  const movie = await Movie.findById(req.params.id);
  if (!movie) throw ApiError.notFound('Movie not found');
  const showtimeIds = await Showtime.find({ movieId: movie._id }).distinct('_id');
  if (await Booking.exists({ showtimeId: { $in: showtimeIds } })) {
    throw ApiError.conflict('This movie has bookings. Set its status to "archived" instead of deleting it.');
  }
  await Showtime.deleteMany({ movieId: movie._id });
  await movie.deleteOne();
  socket.catalogChanged('movie', 'deleted', movie._id);
  res.json({ message: 'Movie deleted', _id: movie._id });
}

module.exports = { listMovies, listGenres, genreList, getMovie, createMovie, updateMovie, deleteMovie };
