class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra; // merged into the JSON response body
  }

  static badRequest(msg, extra) { return new ApiError(400, msg, extra); }
  static unauthorized(msg = 'Not authorized') { return new ApiError(401, msg); }
  static forbidden(msg = 'Forbidden') { return new ApiError(403, msg); }
  static notFound(msg = 'Not found') { return new ApiError(404, msg); }
  static conflict(msg, extra) { return new ApiError(409, msg, extra); }
  static unavailable(msg) { return new ApiError(503, msg); }
}

module.exports = ApiError;
