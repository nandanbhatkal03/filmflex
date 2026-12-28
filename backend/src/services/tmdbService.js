/**
 * Imports real "now playing" and "upcoming" movies from TMDB (themoviedb.org).
 * The API is free for non-commercial use and needs no card: create an account,
 * then Settings -> API to get a key. TMDB_API_KEY accepts either the v3 "API Key"
 * or the v4 "API Read Access Token".
 *
 * Movies are matched by tmdbId, so re-importing updates them in place. Admin
 * choices survive a re-import: the ticket price, an archived status and the
 * featured flag are never overwritten.
 *
 * TMDB's terms require the notice "This product uses the TMDB API but is not
 * endorsed or certified by TMDB." (shown in the site footer).
 */
const Movie = require('../models/Movie');
const socket = require('./socketService');
const { config } = require('../config/env');
const { formatDuration, localDateString } = require('../utils/time');
const { escapeRegex } = require('../utils/format');

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const DEFAULT_PRICE = '₹250'; // display only; real prices come from showtimes
const DEFAULT_RUNTIME = 120; // used when TMDB has no runtime yet (common for upcoming films)
const FEATURED_ON_IMPORT = 3; // the most popular new now-playing titles headline the home page

class TmdbError extends Error {}

const isConfigured = () => Boolean(config.tmdb.apiKey);

function requestFor(path, params, apiKey) {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers = { Accept: 'application/json' };
  // v4 read tokens are JWTs; v3 keys are 32 hex characters and go in the query string.
  if (apiKey.split('.').length === 3) headers.Authorization = `Bearer ${apiKey}`;
  else url.searchParams.set('api_key', apiKey);
  return { url: url.toString(), headers };
}

async function tmdbGet(path, params, { apiKey, fetchImpl }) {
  const { url, headers } = requestFor(path, params, apiKey);
  let res;
  try {
    res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(15000) });
  } catch (err) {
    throw new TmdbError(`Could not reach TMDB (${err.message}).`);
  }
  if (res.status === 401) throw new TmdbError('TMDB rejected TMDB_API_KEY. Check the key in backend/.env.');
  if (res.status === 429) throw new TmdbError('TMDB rate limit reached. Try again in a minute.');
  if (!res.ok) throw new TmdbError(`TMDB returned HTTP ${res.status} for ${path}.`);
  return res.json();
}

/** Runs fn over items with at most `limit` calls in flight. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

function pickTrailer(videos) {
  const list = (videos && videos.results) || [];
  const yt = list.filter((v) => v.site === 'YouTube' && v.key);
  const best =
    yt.find((v) => v.type === 'Trailer' && v.official) || yt.find((v) => v.type === 'Trailer') || yt.find((v) => v.type === 'Teaser');
  return best ? `https://www.youtube.com/embed/${best.key}` : '';
}

/** TMDB movie details -> Movie fields, or null if it can't be shown (no poster or overview). */
function toMovieFields(d) {
  if (!d || !d.poster_path || !d.overview || !d.title || !d.release_date) return null;
  const minutes = d.runtime > 0 ? d.runtime : DEFAULT_RUNTIME;
  const crew = (d.credits && d.credits.crew) || [];
  const cast = (d.credits && d.credits.cast) || [];
  return {
    tmdbId: d.id,
    title: d.title.slice(0, 200),
    description: d.overview.slice(0, 5000),
    posterUrl: `${IMG}/w500${d.poster_path}`,
    backdropUrl: d.backdrop_path ? `${IMG}/w1280${d.backdrop_path}` : `${IMG}/w780${d.poster_path}`,
    duration: formatDuration(minutes),
    durationMinutes: minutes,
    genre: (d.genres || []).map((g) => g.name).filter(Boolean).slice(0, 5),
    releaseDate: new Date(`${d.release_date}T00:00:00Z`),
    director: (crew.find((c) => c.job === 'Director') || {}).name || '',
    cast: cast.slice(0, 6).map((c) => c.name),
    rating: Math.round((d.vote_average || 0) * 10) / 10,
    trailer: pickTrailer(d.videos),
  };
}

/**
 * Fetches TMDB's now-playing and upcoming lists for TMDB_REGION and upserts them.
 * Returns { created, updated, skipped, nowPlaying, upcoming }.
 */
async function importMovies({ apiKey = config.tmdb.apiKey, region = config.tmdb.region, fetchImpl = fetch, pages = 1 } = {}) {
  if (!apiKey) throw new TmdbError('TMDB_API_KEY is not set in backend/.env (free key: themoviedb.org -> Settings -> API).');
  const opts = { apiKey, fetchImpl };
  const list = async (path) => {
    const results = [];
    for (let page = 1; page <= pages; page++) {
      const data = await tmdbGet(path, { region, language: 'en-US', page: String(page) }, opts);
      results.push(...(data.results || []));
      if (page >= (data.total_pages || 1)) break;
    }
    return results;
  };

  const [nowPlaying, upcoming] = await Promise.all([list('/movie/now_playing'), list('/movie/upcoming')]);
  const playingIds = new Set(nowPlaying.map((m) => m.id));
  // A film can be in both lists; keep its highest popularity.
  const popularity = new Map();
  for (const m of [...nowPlaying, ...upcoming]) popularity.set(m.id, Math.max(popularity.get(m.id) || 0, m.popularity || 0));
  const ids = [...new Set([...nowPlaying, ...upcoming].map((m) => m.id))];

  const details = await mapLimit(ids, 5, (id) =>
    tmdbGet(`/movie/${id}`, { language: 'en-US', append_to_response: 'credits,videos' }, opts).catch((err) => {
      if (err instanceof TmdbError && /rejected|rate limit/.test(err.message)) throw err;
      return null; // one broken title shouldn't stop the import
    })
  );

  const today = localDateString();
  const featuredIds = new Set(
    nowPlaying
      .slice()
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, FEATURED_ON_IMPORT)
      .map((m) => m.id)
  );

  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const d of details) {
    const fields = toMovieFields(d);
    if (!fields) {
      skipped++;
      continue;
    }
    const released = fields.releaseDate.toISOString().slice(0, 10) <= today;
    const status = playingIds.has(fields.tmdbId) || released ? 'active' : 'upcoming';

    let existing = await Movie.findOne({ tmdbId: fields.tmdbId });
    if (!existing) {
      // A movie added by hand or by the seed: adopt it instead of creating a duplicate.
      const year = fields.releaseDate.getUTCFullYear();
      existing = await Movie.findOne({
        tmdbId: { $exists: false },
        title: { $regex: `^${escapeRegex(fields.title)}$`, $options: 'i' },
        releaseDate: { $gte: new Date(Date.UTC(year, 0, 1)), $lt: new Date(Date.UTC(year + 1, 0, 1)) },
      });
    }

    if (existing) {
      existing.set(fields);
      // Promote upcoming -> active when it opens; never revive an archived movie.
      if (existing.status === 'upcoming' && status === 'active') existing.status = 'active';
      await existing.save();
      updated++;
    } else {
      await Movie.create({
        ...fields,
        status,
        price: DEFAULT_PRICE,
        isFeatured: featuredIds.has(fields.tmdbId) && (popularity.get(fields.tmdbId) || 0) > 0,
      });
      created++;
    }
  }

  if (created || updated) socket.catalogChanged('movie', 'imported');
  return { created, updated, skipped, nowPlaying: nowPlaying.length, upcoming: upcoming.length };
}

module.exports = { importMovies, isConfigured, toMovieFields, TmdbError };
