const { z } = require('zod');
const { pageQuery } = require('../utils/paginate');
const { parseAmount } = require('../utils/format');
const { parseDurationMinutes, isValidDateString, normalizeTime, localDateString } = require('../utils/time');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const idParams = z.object({ id: objectId });
const email = z.string().trim().toLowerCase().pipe(z.email('Please enter a valid email').max(254));
const password = z.string().min(6, 'Password must be at least 6 characters').max(128);
const dateString = z.string().refine(isValidDateString, 'Use the YYYY-MM-DD format');
const optionalText = (max = 500) => z.string().trim().max(max).optional();
const url = z.string().trim().max(2000);

/** Accepts "350", "₹350" or 350. */
const amount = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = parseAmount(v);
  if (n === null || n < 0 || n > 100000) {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid amount' });
    return z.NEVER;
  }
  return n;
});

/** Accepts "8", 8; must be a positive integer. */
const posInt = (max) => z.coerce.number().int().min(1).max(max);

/** Accepts a Date, an ISO string or "YYYY-MM-DD"; returns a Date. */
const anyDate = z.union([z.string(), z.date()]).transform((v, ctx) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) {
    ctx.addIssue({ code: 'custom', message: 'Invalid date' });
    return z.NEVER;
  }
  return d;
});

/**
 * "YYYY-MM-DD" is taken as is. A full ISO timestamp (what JSON.stringify(date)
 * produces) is converted to the IST calendar date, so local midnight in India
 * doesn't become the previous day.
 */
const showDate = z.union([z.string(), z.date()]).transform((v, ctx) => {
  if (typeof v === 'string' && isValidDateString(v)) return v;
  const d = new Date(v);
  if ((v instanceof Date || /^\d{4}-\d{2}-\d{2}T/.test(v)) && !Number.isNaN(d.getTime())) return localDateString(d);
  ctx.addIssue({ code: 'custom', message: 'Use the YYYY-MM-DD format' });
  return z.NEVER;
});

const showTime = z.string().transform((v, ctx) => {
  const t = normalizeTime(v);
  if (!t) {
    ctx.addIssue({ code: 'custom', message: 'Use a time like 6:30 PM or 18:30' });
    return z.NEVER;
  }
  return t;
});

const stringList = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean));

const seatList = z.array(z.string().trim().min(2).max(4)).min(1, 'Select at least one seat').max(10, 'You can book at most 10 seats at a time');

// ---------- users ----------
const register = z.object({ name: z.string().trim().min(2).max(100), email, password });
const login = z.object({ email, password: z.string().min(1).max(128) });
const updateProfile = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: email.optional(),
  phone: z.string().trim().max(20).regex(/^[+\d\s()-]*$/, 'Invalid phone number').optional(),
  location: optionalText(200),
  dateOfBirth: z.union([z.literal(''), z.null(), anyDate]).optional(),
});
const changePassword = z.object({ currentPassword: z.string().min(1), newPassword: password });

// ---------- password reset ----------
const forgot = z.object({ email });
const resetPassword = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid token'), password });

// ---------- movies ----------
const duration = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const mins = parseDurationMinutes(v);
  if (!mins || mins < 1 || mins > 1000) {
    ctx.addIssue({ code: 'custom', message: 'Use a duration like "2h 35m" or minutes' });
    return z.NEVER;
  }
  return mins;
});

const movieFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(5000),
  posterUrl: url.min(1),
  backdropUrl: url.optional(),
  duration,
  genre: stringList.pipe(z.array(z.string().max(50)).min(1, 'At least one genre is required')),
  releaseDate: anyDate,
  status: z.enum(['active', 'upcoming', 'archived']),
  price: amount,
  director: optionalText(200),
  cast: stringList.optional(),
  rating: z.coerce.number().min(0).max(10).optional(),
  trailer: url.optional(),
  isFeatured: z.boolean().optional(),
};
const createMovie = z.object(movieFields);
const updateMovie = z.object(movieFields).partial();
const movieQuery = z.object({
  status: z.enum(['active', 'upcoming', 'archived']).optional(),
  genre: z.string().max(50).optional(),
  search: z.string().max(100).optional(),
  featured: z.enum(['true', 'false']).optional(),
  sort: z.enum(['rating', 'releaseDate', 'title', 'newest']).optional(),
  ...pageQuery,
});

// ---------- theaters ----------
const theaterFields = {
  name: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(200),
  screens: posInt(50),
  totalSeats: posInt(100000),
  status: z.enum(['active', 'maintenance', 'closed']),
  description: optionalText(5000),
  address: optionalText(500),
  amenities: stringList.optional(),
  features: stringList.optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  imageUrl: url.optional(),
  heroImageUrl: url.optional(),
  phone: optionalText(30),
  email: z.union([z.literal(''), email]).optional(),
  website: optionalText(300),
  openHours: z.object({ weekday: optionalText(100), weekend: optionalText(100) }).optional(),
  distance: optionalText(50),
  established: optionalText(50),
  seatingTypes: stringList.optional(),
  basePrice: amount.optional(),
};
const createTheater = z.object(theaterFields);
const updateTheater = z.object(theaterFields).partial();
const theaterQuery = z.object({
  status: z.enum(['active', 'maintenance', 'closed']).optional(),
  search: z.string().max(100).optional(),
  ...pageQuery,
});
const theaterShowtimesQuery = z.object({ date: dateString.optional() });

// ---------- showtimes ----------
const screen = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const m = String(v).trim().match(/^(?:screen\s*)?(\d{1,2})$/i);
  if (!m || parseInt(m[1], 10) < 1) {
    ctx.addIssue({ code: 'custom', message: 'Screen must be a number like 1 or "Screen 1"' });
    return z.NEVER;
  }
  return String(parseInt(m[1], 10));
});
const showtimeFields = {
  movieId: objectId,
  theaterId: objectId,
  screen,
  date: showDate,
  time: showTime,
  price: amount,
  totalSeats: posInt(2600),
  status: z.enum(['scheduled', 'ongoing', 'completed', 'cancelled']).optional(),
};
const createShowtime = z.object(showtimeFields);
const updateShowtime = z.object(showtimeFields).partial();
const showtimeQuery = z.object({
  movieId: objectId.optional(),
  theaterId: objectId.optional(),
  date: dateString.optional(),
  status: z.enum(['scheduled', 'ongoing', 'completed', 'cancelled']).optional(),
  grouped: z.enum(['true', 'false']).optional(),
  all: z.enum(['true', 'false']).optional(),
  /** Movie title or theater name (admin list). */
  search: z.string().max(100).optional(),
  ...pageQuery,
});
const dateRangeQuery = z.object({ startDate: dateString, endDate: dateString, ...pageQuery });
const pageOnlyQuery = z.object({ ...pageQuery });
const optionalDateRangeQuery = z.object({ startDate: dateString.optional(), endDate: dateString.optional() });
const seatsBody = z.object({ seats: seatList, holdToken: z.string().max(100).optional() });

// ---------- bookings ----------
const customerDetails = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100),
  email,
  phone: z.string().trim().regex(/^[+\d\s()-]{7,20}$/, 'Enter a valid phone number'),
});
const createBooking = z.object({
  showtimeId: objectId,
  seats: seatList,
  customerDetails,
  paymentMethod: z.string().max(30).optional(),
  promoCode: z.string().trim().max(30).optional().nullable(),
  holdToken: z.string().max(100).optional(),
});
const quoteBody = z.object({
  showtimeId: objectId,
  seats: seatList,
  promoCode: z.string().trim().max(30).optional().nullable(),
});
const codeParams = z.object({ code: z.string().trim().toUpperCase().regex(/^FLX-[A-Z0-9]{8}$/, 'Invalid confirmation code') });
const checkoutBody = z.object({ bookingId: objectId });

// ---------- settings ----------
const generalSettings = z.object({
  siteName: z.string().trim().min(1).max(100),
  siteDescription: z.string().trim().max(500),
  contactEmail: z.union([z.literal(''), email]),
  supportPhone: z.string().trim().max(30),
});
const featureSettings = z.object({
  featureToggles: z.object({
    onlineBooking: z.boolean(),
    guestCheckout: z.boolean(),
    showTrailers: z.boolean(),
    reviewsEnabled: z.boolean(),
    membershipProgram: z.boolean(),
    specialOffers: z.boolean(),
    automaticEmails: z.boolean(),
  }).partial(),
});
const notificationSettings = z.object({
  notificationSettings: z.object({
    bookingConfirmations: z.boolean(),
    reminders: z.boolean(),
    specialOffers: z.boolean(),
    newsletters: z.boolean(),
    systemUpdates: z.boolean(),
  }).partial().optional(),
  emailSettings: z.object({
    senderEmail: z.union([z.literal(''), email]),
    emailFooter: z.string().max(500),
  }).partial().optional(),
});
const paymentSettings = z.object({
  paymentSettings: z.object({
    currency: z.literal('INR', { message: 'Only INR is supported' }),
  }).passthrough(),
});

module.exports = {
  objectId, idParams, codeParams,
  register, login, updateProfile, changePassword, forgot, resetPassword,
  createMovie, updateMovie, movieQuery,
  createTheater, updateTheater, theaterQuery, theaterShowtimesQuery,
  createShowtime, updateShowtime, showtimeQuery, dateRangeQuery, pageOnlyQuery, optionalDateRangeQuery, seatsBody,
  createBooking, quoteBody, checkoutBody,
  generalSettings, featureSettings, notificationSettings, paymentSettings,
};
