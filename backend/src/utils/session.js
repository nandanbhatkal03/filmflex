/**
 * Browser sessions live in HttpOnly cookies, so page scripts (and any XSS) can't read
 * the token. Customers and admins have separate cookies, as before with separate
 * tokens: admin screens send `X-Auth-Scope: admin` to use the admin session.
 *
 * CSRF: double-submit. The server sets a random ff_csrf cookie (HttpOnly) and gives the
 * same value to the app in a response body (login, GET /api/csrf). Every state-changing
 * request that carries a session cookie must echo it in the X-CSRF-Token header.
 * Another site can make the browser send the cookies, but can't read the value to send
 * the header.
 */
const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const { randomToken, safeEqual } = require('./tokens');
const ApiError = require('./ApiError');

const SESSION_COOKIES = { user: 'ff_user', admin: 'ff_admin' };
const CSRF_COOKIE = 'ff_csrf';
const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_RE = /^[a-f0-9]{64}$/;

const scopeOf = (req) => (String(req.get('x-auth-scope') || '').toLowerCase() === 'admin' ? 'admin' : 'user');

function cookieOptions(maxAge) {
  return { httpOnly: true, secure: config.cookie.secure, sameSite: config.cookie.sameSite, path: '/', ...(maxAge ? { maxAge } : {}) };
}

/** The session token for this request's scope, from its cookie. */
function readSessionToken(req) {
  return (req.cookies && req.cookies[SESSION_COOKIES[scopeOf(req)]]) || null;
}

/** Makes sure the browser has a CSRF cookie and returns its value. */
function ensureCsrf(req, res) {
  const existing = req.cookies && req.cookies[CSRF_COOKIE];
  const value = existing && CSRF_RE.test(existing) ? existing : randomToken(32);
  res.cookie(CSRF_COOKIE, value, cookieOptions(30 * 24 * 3600 * 1000));
  return value;
}

/** Signs `token` into the scope's cookie (it lives as long as the JWT). Returns the CSRF token. */
function issueSession(req, res, token, scope) {
  const { exp } = jwt.decode(token);
  res.cookie(SESSION_COOKIES[scope], token, cookieOptions(Math.max(0, exp * 1000 - Date.now())));
  return ensureCsrf(req, res);
}

function clearSession(res, scope) {
  res.clearCookie(SESSION_COOKIES[scope], cookieOptions());
}

/** Rejects state-changing requests that carry a session cookie but no matching CSRF header. */
function csrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cookies = req.cookies || {};
  const hasSession = Object.values(SESSION_COOKIES).some((name) => cookies[name]);
  if (!hasSession) return next(); // nothing ambient to abuse (login, register, guest calls)
  const sent = req.get(CSRF_HEADER);
  const expected = cookies[CSRF_COOKIE];
  if (!sent || !expected || !safeEqual(sent, expected)) {
    return next(ApiError.forbidden('Missing or invalid CSRF token. Reload the page and try again.'));
  }
  next();
}

/** Minimal Cookie header parser for the Socket.IO handshake (Express requests use cookie-parser). */
function parseCookieHeader(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

module.exports = {
  SESSION_COOKIES,
  CSRF_COOKIE,
  scopeOf,
  readSessionToken,
  ensureCsrf,
  issueSession,
  clearSession,
  csrfProtection,
  parseCookieHeader,
};
