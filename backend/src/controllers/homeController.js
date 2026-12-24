const Movie = require('../models/Movie');
const Promo = require('../models/Promo');
const { genreList } = require('./movieController');

async function featuredMovies() {
  const featured = await Movie.find({ status: 'active', isFeatured: true }).sort({ rating: -1 }).limit(10);
  if (featured.length) return featured;
  return Movie.find({ status: 'active' }).sort({ rating: -1 }).limit(5);
}

const nowPlaying = () => Movie.find({ status: 'active' }).sort({ releaseDate: -1, title: 1 });

async function activePromos() {
  const promos = await Promo.find({
    active: true,
    $or: [{ validUntil: null }, { validUntil: { $gt: new Date() } }],
  }).sort({ createdAt: 1 });
  return promos.map((p) => ({
    id: p._id,
    title: p.title,
    description: p.description,
    imageUrl: p.imageUrl,
    code: p.code,
    type: p.type,
    discount: p.discount,
    validUntil: p.validUntil,
    note: p.note,
    redeemOnline: p.type === 'discount' || p.type === 'bogo',
  }));
}

async function getHome(_req, res) {
  const [featured, playing, genres, promos] = await Promise.all([featuredMovies(), nowPlaying(), genreList(), activePromos()]);
  res.json({ featuredMovies: featured, nowPlayingMovies: playing, genres, promos });
}

module.exports = {
  getHome,
  getFeatured: async (_req, res) => res.json(await featuredMovies()),
  getNowPlaying: async (_req, res) => res.json(await nowPlaying()),
  getGenres: async (_req, res) => res.json(await genreList()),
  getPromos: async (_req, res) => res.json(await activePromos()),
};
