/**
 * Defence in depth against NoSQL operator injection. Every route already validates its
 * input with zod (fields are typed, unknown keys dropped), so an object like
 * { "$gt": "" } can't reach a query. This rejects any body or query key that starts with
 * "$" or contains "." before it gets that far.
 *
 * (Mongoose's global sanitizeFilter isn't used: it would also neutralise the operators
 * this codebase writes itself, such as { startsAt: { $gt: now } }.)
 */
const ApiError = require('../utils/ApiError');

function hasOperatorKey(value, depth = 0) {
  if (depth > 20 || value === null || typeof value !== 'object') return false;
  return Object.keys(value).some((k) => k.startsWith('$') || k.includes('.') || hasOperatorKey(value[k], depth + 1));
}

module.exports = function rejectOperatorKeys(req, _res, next) {
  if (hasOperatorKey(req.body) || hasOperatorKey(req.query)) {
    return next(ApiError.badRequest('Field names may not start with "$" or contain "."'));
  }
  next();
};
