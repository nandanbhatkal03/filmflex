const { config } = require('../config/env');

const OFFSET_MS = config.utcOffsetMinutes * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" for the given instant, in the cinema's local time (IST). */
function localDateString(d = new Date()) {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

function isValidDateString(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Adds whole days to a "YYYY-MM-DD" string. */
function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Parses "6:00 PM", "06:00pm" or "18:30" into minutes after midnight.
 * Returns null for anything else.
 */
function parseTimeToMinutes(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim().toUpperCase();
  let m = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (m) {
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (h < 1 || h > 12 || min > 59) return null;
    if (m[3] === 'AM' && h === 12) h = 0;
    if (m[3] === 'PM' && h !== 12) h += 12;
    return h * 60 + min;
  }
  m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m) {
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (h > 23 || min > 59) return null;
    return h * 60 + min;
  }
  return null;
}

/** Minutes after midnight to "h:mm AM". */
function formatMinutes(total) {
  const h24 = Math.floor(total / 60);
  const min = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${suffix}`;
}

function normalizeTime(input) {
  const mins = parseTimeToMinutes(input);
  return mins === null ? null : formatMinutes(mins);
}

/** The UTC instant of a local (IST) date + time. */
function toInstant(dateStr, timeStr) {
  const mins = parseTimeToMinutes(timeStr);
  if (!isValidDateString(dateStr) || mins === null) return null;
  const midnightUtc = Date.parse(`${dateStr}T00:00:00Z`);
  return new Date(midnightUtc + mins * 60000 - OFFSET_MS);
}

/** Start of the local day as a UTC instant. */
function startOfLocalDay(dateStr) {
  return new Date(Date.parse(`${dateStr}T00:00:00Z`) - OFFSET_MS);
}

/** Day of week (0 = Sunday) of a "YYYY-MM-DD" string. */
function dayOfWeek(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

/** Parses "2h 49m", "169", "169 min" or a number into minutes. */
function parseDurationMinutes(input) {
  if (typeof input === 'number' && Number.isFinite(input)) return Math.round(input);
  if (typeof input !== 'string') return null;
  const s = input.trim().toLowerCase();
  if (/^\d+(\s*(m|min|mins|minutes))?$/.test(s)) return parseInt(s, 10);
  const m = s.match(/^(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/);
  if (m && (m[1] || m[2])) return (parseInt(m[1] || '0', 10) * 60) + parseInt(m[2] || '0', 10);
  return null;
}

function formatDuration(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

module.exports = {
  localDateString,
  isValidDateString,
  addDays,
  parseTimeToMinutes,
  formatMinutes,
  normalizeTime,
  toInstant,
  startOfLocalDay,
  dayOfWeek,
  parseDurationMinutes,
  formatDuration,
  OFFSET_MS,
};
