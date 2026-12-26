const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');

function signToken(user) {
  return jwt.sign({ sub: String(user._id), tv: user.tokenVersion || 0 }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

function readBearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/** Resolves the user for a token, or throws 401. The role always comes from the DB. */
async function userFromToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Not authorized, token invalid or expired');
  }
  const user = await User.findById(payload.sub);
  if (!user || (payload.tv || 0) !== (user.tokenVersion || 0)) {
    throw ApiError.unauthorized('Not authorized, session is no longer valid');
  }
  return user;
}

async function protect(req, _res, next) {
  const token = readBearer(req);
  if (!token) throw ApiError.unauthorized('Not authorized, no token');
  req.user = await userFromToken(token);
  next();
}

/** Attaches req.user when a valid token is present; never fails because of a token. */
async function optionalAuth(req, _res, next) {
  const token = readBearer(req);
  if (token) {
    try {
      req.user = await userFromToken(token);
    } catch {
      req.user = undefined;
    }
  }
  next();
}

function adminOnly(req, _res, next) {
  if (!req.user) throw ApiError.unauthorized('Not authorized, no token');
  if (req.user.role !== 'admin') throw ApiError.forbidden('Admin access required');
  next();
}

module.exports = { signToken, userFromToken, protect, optionalAuth, adminOnly, requireAdmin: [protect, adminOnly] };
