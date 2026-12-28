const { z } = require('zod');

/**
 * Offset pagination for list endpoints.
 *
 * The body stays a plain JSON array (every existing client keeps working); the
 * metadata goes in headers, the way GitHub's API does it:
 *   X-Total-Count, X-Page, X-Per-Page, X-Total-Pages, and an RFC 8288 Link header
 *   with first/prev/next/last.
 * Every list has a hard upper bound, so no request can ask for an unbounded result.
 */

/** zod fields to spread into a query schema. */
const pageQuery = {
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).optional(),
};

/** { page, limit, skip } from a validated query, with limit clamped to maxLimit. */
function pageParams(q, { defaultLimit, maxLimit }) {
  const page = q.page || 1;
  const limit = Math.min(q.limit || defaultLimit, maxLimit);
  return { page, limit, skip: (page - 1) * limit };
}

function linkHeader(req, page, totalPages, limit) {
  // originalUrl's path: the full /api/... path, without the router's trailing slash.
  const base = `${req.protocol}://${req.get('host')}${req.originalUrl.split('?')[0].replace(/(.)\/$/, '$1')}`;
  const url = (p) => {
    const params = new URLSearchParams(req.query);
    params.set('page', String(p));
    params.set('limit', String(limit));
    return `<${base}?${params}>`;
  };
  const links = [`${url(1)}; rel="first"`];
  if (page > 1) links.push(`${url(Math.min(page - 1, totalPages))}; rel="prev"`);
  if (page < totalPages) links.push(`${url(page + 1)}; rel="next"`);
  links.push(`${url(totalPages)}; rel="last"`);
  return links.join(', ');
}

/**
 * Runs `query` (a Mongoose query, not yet executed) for one page, counts `filter`
 * on `model`, sets the headers, and sends the page.
 */
async function sendPage(req, res, { model, filter, query, defaultLimit = 50, maxLimit = 100, map = (x) => x }) {
  const { page, limit, skip } = pageParams(req.validQuery || {}, { defaultLimit, maxLimit });
  const [items, total] = await Promise.all([query.skip(skip).limit(limit), model.countDocuments(filter)]);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  res.set({
    'X-Total-Count': String(total),
    'X-Page': String(page),
    'X-Per-Page': String(limit),
    'X-Total-Pages': String(totalPages),
    Link: linkHeader(req, page, totalPages, limit),
  });
  res.json(map(items));
}

/** Headers browsers may read on cross-origin responses (for CORS exposedHeaders). */
const PAGINATION_HEADERS = ['X-Total-Count', 'X-Page', 'X-Per-Page', 'X-Total-Pages', 'Link'];

module.exports = { pageQuery, pageParams, sendPage, PAGINATION_HEADERS };
