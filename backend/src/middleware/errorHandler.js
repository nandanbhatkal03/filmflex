const { ZodError } = require('zod');
const mongoose = require('mongoose');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');

function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = 500;
  let body = { message: 'Internal server error' };

  if (err instanceof ApiError) {
    status = err.status;
    body = { message: err.message, ...err.extra };
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      message: 'Validation failed',
      errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  } else if (err instanceof mongoose.Error.CastError) {
    status = 404;
    body = { message: 'Not found' };
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    body = {
      message: 'Validation failed',
      errors: Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })),
    };
  } else if (err && err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'value';
    body = { message: `That ${field} is already in use` };
  } else if (err && err.type === 'entity.parse.failed') {
    status = 400;
    body = { message: 'Malformed JSON body' };
  } else if (err && err.type === 'entity.too.large') {
    status = 413;
    body = { message: 'Request body too large' };
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
    if (!config.isProd && err && err.message) body.detail = err.message;
  }
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
