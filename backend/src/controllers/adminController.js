const analytics = require('../services/analyticsService');
const ApiError = require('../utils/ApiError');

function range(req) {
  const { startDate, endDate } = req.validQuery || {};
  if (startDate && endDate && startDate > endDate) throw ApiError.badRequest('startDate must be on or before endDate');
  return [startDate, endDate];
}

module.exports = {
  stats: async (_req, res) => res.json(await analytics.stats()),
  revenue: async (_req, res) => res.json(await analytics.revenueLast7Days()),
  genres: async (_req, res) => res.json(await analytics.genres()),
  theaterOccupancy: async (_req, res) => res.json(await analytics.theaterOccupancy()),
  topMovies: async (_req, res) => res.json(await analytics.topMovies()),
  monthlyRevenue: async (_req, res) => res.json(await analytics.monthlyRevenue()),
  demographics: async (_req, res) => res.json(await analytics.demographics()),
  weeklyTrends: async (_req, res) => res.json(await analytics.weeklyTrends()),
  dailyTicketSales: async (req, res) => res.json(await analytics.dailyTicketSales(...range(req))),
  movieRevenue: async (req, res) => res.json(await analytics.movieRevenue(...range(req))),
  showtimeRevenue: async (req, res) => res.json(await analytics.showtimeRevenue(...range(req))),
  historicalRevenue: async (_req, res) => res.json(await analytics.historicalRevenue()),
};
