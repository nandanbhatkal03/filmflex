/**
 * Response contracts: the shape of every JSON body the API sends, as zod schemas.
 *
 * They are the single source of truth for both sides:
 * - test/contracts.test.js calls the real endpoints and checks each response against
 *   these schemas (strict objects, so a renamed, missing or leaked field fails the test);
 * - scripts/generate-api-types.js turns them, and the request validators in
 *   src/validators, into TypeScript types for the frontend
 *   (frontend/src/types/api.generated.ts). A test fails when that file is out of date.
 *
 * Dates are ISO strings and ids are strings here, because that is what JSON carries.
 */
const { z } = require('zod');

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const isoDate = z.iso.datetime();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/); // "YYYY-MM-DD" (IST)
const timestamps = { createdAt: isoDate, updatedAt: isoDate };
const obj = z.strictObject;

// ---------- catalog ----------
const MovieStatus = z.enum(['active', 'upcoming', 'archived']);
const Movie = obj({
  _id: id,
  title: z.string(),
  description: z.string(),
  posterUrl: z.string(),
  backdropUrl: z.string(),
  duration: z.string(), // display form, e.g. "2h 49m"
  durationMinutes: z.number(),
  genre: z.array(z.string()),
  releaseDate: isoDate,
  status: MovieStatus,
  price: z.string(),
  director: z.string(),
  cast: z.array(z.string()),
  rating: z.number(),
  trailer: z.string(),
  isFeatured: z.boolean(),
  tmdbId: z.number().optional(),
  ...timestamps,
});

const TheaterStatus = z.enum(['active', 'maintenance', 'closed']);
const Theater = obj({
  _id: id,
  name: z.string(),
  location: z.string(),
  address: z.string(),
  description: z.string(),
  screens: z.number(),
  totalSeats: z.number(),
  status: TheaterStatus,
  amenities: z.array(z.string()),
  features: z.array(z.string()),
  rating: z.number(),
  imageUrl: z.string(),
  heroImageUrl: z.string(),
  phone: z.string(),
  email: z.string(),
  website: z.string(),
  openHours: obj({ weekday: z.string(), weekend: z.string() }),
  distance: z.string(),
  established: z.string(),
  seatingTypes: z.array(z.string()),
  basePrice: z.number(),
  ...timestamps,
});

const ShowtimeStatus = z.enum(['scheduled', 'ongoing', 'completed', 'cancelled']);
/** The movie and theater fields a showtime carries (null if the movie or theater was deleted). */
const ShowtimeMovie = Movie.omit({ isFeatured: true, tmdbId: true, createdAt: true, updatedAt: true });
const ShowtimeTheater = Theater.pick({ _id: true, name: true, location: true, screens: true, status: true });
const Showtime = obj({
  _id: id,
  movieId: ShowtimeMovie.nullable(),
  theaterId: ShowtimeTheater.nullable(),
  screen: z.string(),
  date: day,
  time: z.string(), // "6:00 PM" (IST)
  startsAt: isoDate,
  endsAt: isoDate.optional(),
  price: z.number(),
  totalSeats: z.number(),
  seatsPerRow: z.number(),
  bookedCount: z.number(),
  availableSeats: z.number(),
  status: ShowtimeStatus,
  autoScheduled: z.boolean(),
  ...timestamps,
});
const ShowtimeUpdated = Showtime.extend({ cancelledBookings: z.number().optional() });

/** One show in the grouped listings. */
const ShowtimeSlot = obj({
  id,
  time: z.string(),
  screen: z.string(),
  price: z.number(),
  availableSeats: z.number(),
  totalSeats: z.number(),
  date: day,
  status: ShowtimeStatus,
});
const MovieSummary = Movie.pick({ _id: true, title: true, posterUrl: true, duration: true, durationMinutes: true, genre: true, rating: true });
const MovieShowtimes = obj({ movie: MovieSummary, times: z.array(ShowtimeSlot) });
const TheaterShowtimes = obj({
  theater: Theater.pick({ _id: true, name: true, location: true }),
  movies: z.array(MovieShowtimes),
});

// ---------- seats ----------
const SeatStatus = z.enum(['available', 'locked', 'reserved']);
const Seat = obj({ id: z.string(), status: SeatStatus, lockedByYou: z.literal(true).optional() });
const SeatLayout = obj({
  showtimeId: id,
  /** { A: { "1": seat, ... }, B: ... } */
  seatLayout: z.record(z.string(), z.record(z.string(), Seat)),
  price: z.number(),
  availableSeats: z.number(),
  totalSeats: z.number(),
  seatsPerRow: z.number(),
  lockExpiresAt: isoDate.nullable(),
  bookable: z.boolean(),
});
const SeatsLocked = obj({ message: z.string(), seats: z.array(z.string()), lockedUntil: isoDate, holdToken: z.string().optional() });
const SeatsReleased = obj({ message: z.string(), released: z.array(z.string()) });
const SeatsReserved = obj({ message: z.string(), seats: z.array(z.string()) });

// ---------- bookings and payments ----------
const BookingStatus = z.enum(['pending', 'confirmed', 'cancelled', 'expired']);
const Quote = obj({
  ticketPrice: z.number(),
  seatCount: z.number(),
  subtotal: z.number(),
  convenienceFeePercent: z.number(),
  convenienceFee: z.number(),
  discount: z.number(),
  promoCode: z.string().nullable(),
  promoTitle: z.string().nullable(),
  promoNote: z.string().nullable(),
  totalAmount: z.number(), // whole rupees
  currency: z.literal('INR'),
});
const BookingPayment = obj({
  provider: z.string().optional(),
  sessionId: z.string().optional(),
  sessionUrl: z.string().optional(),
  sessionExpiresAt: isoDate.optional(),
  paymentIntentId: z.string().optional(),
  status: z.string().optional(), // open | paid | expired
  amount: z.number().optional(), // paise
  currency: z.string().optional(),
  paidAt: isoDate.optional(),
  awaitingWebhookSince: isoDate.optional(),
});
const BookingRefund = obj({
  status: z.string().optional(), // requested | processed | failed
  refundId: z.string().optional(),
  amount: z.number().optional(), // paise
  reason: z.string().optional(),
  error: z.string().optional(),
});
const Booking = obj({
  _id: id,
  bookingId: id,
  confirmationCode: z.string(),
  /** Left out (with payment and refund) when someone other than the owner looks a booking up by code. */
  userId: id.nullable().optional(),
  showtimeId: obj({ _id: id, date: day, time: z.string(), screen: z.string(), startsAt: isoDate, price: z.number() }).nullable(),
  movieId: Movie.pick({ _id: true, title: true, posterUrl: true, duration: true, genre: true }).nullable(),
  theaterId: Theater.pick({ _id: true, name: true, location: true, address: true }).nullable(),
  seats: z.array(z.string()),
  ticketPrice: z.number(),
  subtotal: z.number(),
  convenienceFee: z.number(),
  discount: z.number(),
  promoCode: z.string().nullable(),
  totalAmount: z.number(),
  currency: z.string(),
  status: BookingStatus,
  cancelReason: z.string().nullable(),
  customerName: z.string(),
  customerEmail: z.string(),
  customerPhone: z.string(),
  paymentMethod: z.string(),
  payment: BookingPayment.optional(),
  refund: BookingRefund.optional(),
  expiresAt: isoDate.optional(),
  confirmedAt: isoDate.optional(),
  cancelledAt: isoDate.optional(),
  ...timestamps,
});
const PendingBooking = Booking.extend({ convenienceFeePercent: z.number(), guestToken: z.string().optional() });
const BookingCancelled = obj({ message: z.string(), booking: Booking });
const PendingBookingCancelled = obj({ message: z.string(), released: z.array(z.string()), booking: Booking });
const CheckoutSession = obj({ url: z.string(), sessionId: z.string(), holdExpiresAt: isoDate, bookingId: id });

// ---------- users ----------
const Role = z.enum(['user', 'admin']);
const PublicUser = obj({ _id: id, name: z.string(), email: z.string(), phone: z.string(), role: Role });
/** Login, register and session responses. The session itself is an HttpOnly cookie. */
const SessionUser = PublicUser.extend({ csrfToken: z.string() });
const Profile = obj({
  _id: id,
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  profilePicture: z.string(),
  dateOfBirth: isoDate.nullable(),
  role: Role,
  membershipType: z.string(),
  loyaltyPoints: z.number(),
  totalBookings: z.number(),
  moviesWatched: z.number(),
  createdAt: isoDate,
});
const PasswordChanged = obj({ message: z.string(), csrfToken: z.string() });
const ResetTokenStatus = obj({ valid: z.boolean() });
const CsrfToken = obj({ csrfToken: z.string() });

// ---------- home ----------
const PromoType = z.enum(['discount', 'bogo', 'combo', 'upgrade']);
const Promo = obj({
  id,
  title: z.string(),
  description: z.string(),
  imageUrl: z.string(),
  code: z.string(),
  type: PromoType,
  discount: z.number(),
  validUntil: isoDate.nullable(),
  note: z.string(),
  redeemOnline: z.boolean(),
});
/** "All" first, then every genre in use. */
const Genres = z.array(z.string());
const Home = obj({ featuredMovies: z.array(Movie), nowPlayingMovies: z.array(Movie), genres: Genres, promos: z.array(Promo) });

// ---------- admin ----------
const Settings = obj({
  siteName: z.string(),
  siteDescription: z.string(),
  contactEmail: z.string(),
  supportPhone: z.string(),
  featureToggles: obj({
    onlineBooking: z.boolean(),
    guestCheckout: z.boolean(),
    showTrailers: z.boolean(),
    reviewsEnabled: z.boolean(),
    membershipProgram: z.boolean(),
    specialOffers: z.boolean(),
    automaticEmails: z.boolean(),
  }),
  notificationSettings: obj({
    bookingConfirmations: z.boolean(),
    reminders: z.boolean(),
    specialOffers: z.boolean(),
    newsletters: z.boolean(),
    systemUpdates: z.boolean(),
  }),
  emailSettings: obj({ senderEmail: z.string(), emailFooter: z.string() }),
  paymentSettings: obj({ currency: z.literal('INR'), convenienceFeePercent: z.number() }),
  ...timestamps,
});
const CatalogStatus = obj({ tmdbConfigured: z.boolean(), tmdbRegion: z.string(), tmdbSyncHours: z.number(), autoScheduleDays: z.number() });
const ScheduleRebuilt = obj({ removed: z.number(), created: z.number() });
const CatalogImported = obj({
  movies: obj({ created: z.number(), updated: z.number(), skipped: z.number(), nowPlaying: z.number(), upcoming: z.number() }),
  showtimes: ScheduleRebuilt,
});
const ScheduleRebuildResult = obj({ showtimes: ScheduleRebuilt });

const DashboardStats = obj({
  stats: z.array(obj({ title: z.string(), value: z.string(), change: z.string(), positive: z.boolean() })),
});
const RevenueDay = obj({ name: z.string(), date: day, revenue: z.number() });
/** Genre share (tickets) and theater occupancy (percent). */
const NameValue = obj({ name: z.string(), value: z.number() });
const TopMovie = obj({
  _id: id, title: z.string(), poster: z.string(), bookings: z.number(), tickets: z.number(),
  revenue: z.string(), // formatted, e.g. "₹1,200"
  revenueValue: z.number(),
});
const MonthRevenue = obj({ month: z.string(), yearMonth: z.string(), revenue: z.number() });
const AgeGroup = obj({ name: z.string(), value: z.number(), tickets: z.number() });
const WeekdayTickets = obj({ day: z.string(), tickets: z.number() });
const DailyTicketSales = obj({ date: day, tickets: z.number(), price: z.number(), revenue: z.number() });
const ShowtimeRevenue = obj({
  id,
  movieId: id.nullable(),
  movieTitle: z.string(),
  theaterId: id.nullable(),
  theaterName: z.string(),
  date: day,
  time: z.string(),
  revenue: z.number(),
  totalSeats: z.number(),
  bookedSeats: z.number(),
  availableSeats: z.number(),
  price: z.number(),
  screen: z.string(),
  posterUrl: z.string(),
});
const seatTotals = { revenue: z.number(), totalSeats: z.number(), bookedSeats: z.number(), availableSeats: z.number() };
const MovieRevenue = obj({
  id: id.nullable(),
  title: z.string(),
  ...seatTotals,
  posterUrl: z.string(),
  releaseDate: isoDate.nullable(),
  endDate: day.nullable(),
});
const HistoricalRevenueDay = obj({
  date: day,
  showtimeRevenue: z.array(obj({
    date: day, totalRevenue: z.number(), totalSeats: z.number(), bookedSeats: z.number(), availableSeats: z.number(), showtimes: z.number(),
  })),
  movieRevenue: z.array(obj({ date: day, movieId: id.nullable(), id: id.nullable(), title: z.string(), ...seatTotals, posterUrl: z.string() })),
});

// ---------- shared ----------
const Message = obj({ message: z.string() });
const Deleted = obj({ message: z.string(), _id: id });
/** Every error response. A few add details (listed below). */
const ApiErrorBody = z.looseObject({
  message: z.string(),
  errors: z.array(obj({ path: z.string(), message: z.string() })).optional(),
  detail: z.string().optional(), // development only
  unavailableSeats: z.array(z.string()).optional(), // 409 from lock-seats: seats someone else holds
  notReserved: z.array(z.string()).optional(), // 409 from reserve-seats
  requestId: z.string().optional(), // 5xx: the id of the request in the server logs
});
const Liveness = obj({ status: z.literal('ok'), uptime: z.number() });
const Readiness = obj({ status: z.enum(['ready', 'not ready']), db: z.enum(['connected', 'disconnected']) });
const Health = obj({
  status: z.enum(['ok', 'unavailable']),
  db: z.enum(['connected', 'disconnected']),
  stripe: z.string(),
  email: z.string(),
});

// ---------- Socket.IO events (server -> client) ----------
const SeatEvent = obj({ showtimeId: id, seats: z.array(z.string()) });
const CatalogChanged = obj({ entity: z.enum(['movie', 'theater', 'showtime', 'promo']), action: z.string(), id: z.string().optional() });
const ShowtimeAvailability = obj({ showtimeId: id, availableSeats: z.number(), totalSeats: z.number() });
const AdminStatsChanged = obj({ reason: z.string(), showtimeId: id.optional() });

/**
 * Every API route and the body it answers with on success. test/contracts.test.js checks
 * that this table lists every route in src/routes, and that each response matches.
 */
const list = z.array;
const endpoints = {
  'GET /api/health': Health,
  'GET /api/health/live': Liveness,
  'GET /api/health/ready': Readiness,
  'GET /api/csrf': CsrfToken,

  'POST /api/users': SessionUser,
  'POST /api/users/login': SessionUser,
  'POST /api/users/admin/login': SessionUser,
  'GET /api/users/session': SessionUser,
  'POST /api/users/logout': Message,
  'GET /api/users/profile': Profile,
  'PUT /api/users/profile': Profile,
  'PUT /api/users/profile/password': PasswordChanged,

  'POST /api/password/forgot': Message,
  'GET /api/password/validate/:token': ResetTokenStatus,
  'POST /api/password/reset': Message,

  'GET /api/movies': list(Movie), // paged
  'GET /api/movies/genres': Genres,
  'GET /api/movies/:id': Movie,
  'POST /api/movies': Movie,
  'PUT /api/movies/:id': Movie,
  'DELETE /api/movies/:id': Deleted,

  'GET /api/theaters': list(Theater), // paged
  'GET /api/theaters/:id': Theater,
  'GET /api/theaters/:id/showtimes': list(MovieShowtimes),
  'POST /api/theaters': Theater,
  'PUT /api/theaters/:id': Theater,
  'DELETE /api/theaters/:id': Deleted,

  /** Paged list, or with grouped=true one day of shows grouped by theater (TheaterShowtimes[]). */
  'GET /api/showtimes': z.union([list(Showtime), list(TheaterShowtimes)]),
  'GET /api/showtimes/available-dates': list(day),
  'GET /api/showtimes/date-range': list(Showtime), // paged
  'GET /api/showtimes/:id': Showtime,
  'POST /api/showtimes': Showtime,
  'PUT /api/showtimes/:id': ShowtimeUpdated,
  'DELETE /api/showtimes/:id': Deleted,
  'GET /api/showtimes/:id/seats': SeatLayout,
  'POST /api/showtimes/:id/lock-seats': SeatsLocked,
  'POST /api/showtimes/:id/release-seats': SeatsReleased,
  'POST /api/showtimes/:id/reserve-seats': SeatsReserved,

  'GET /api/bookings': list(Booking), // paged
  'POST /api/bookings/quote': Quote,
  'POST /api/bookings/pending': PendingBooking,
  'POST /api/bookings': PendingBooking,
  'POST /api/bookings/guest': PendingBooking,
  'GET /api/bookings/confirmation/:code': Booking,
  'PUT /api/bookings/:id/cancel-pending': PendingBookingCancelled,
  'PUT /api/bookings/:id/cancel': BookingCancelled,
  'GET /api/bookings/:id': Booking,

  'POST /api/payments/checkout-session': CheckoutSession,
  'POST /api/payments/stripe/webhook': z.looseObject({ received: z.literal(true) }), // for Stripe, not the app

  'GET /api/home': Home,
  'GET /api/home/featured': list(Movie),
  'GET /api/home/now-playing': list(Movie),
  'GET /api/home/genres': Genres,
  'GET /api/home/promos': list(Promo),

  'GET /api/admin/dashboard/stats': DashboardStats,
  'GET /api/admin/dashboard/revenue': list(RevenueDay),
  'GET /api/admin/dashboard/genres': list(NameValue),
  'GET /api/admin/dashboard/theater-occupancy': list(NameValue),
  'GET /api/admin/dashboard/top-movies': list(TopMovie),
  'GET /api/admin/dashboard/monthly-revenue': list(MonthRevenue),
  'GET /api/admin/dashboard/demographics': list(AgeGroup),
  'GET /api/admin/dashboard/weekly-trends': list(WeekdayTickets),
  'GET /api/admin/dashboard/daily-ticket-sales': list(DailyTicketSales),
  'GET /api/admin/dashboard/movie-revenue': list(MovieRevenue),
  'GET /api/admin/dashboard/showtime-revenue': list(ShowtimeRevenue),
  'GET /api/admin/dashboard/historical-revenue': list(HistoricalRevenueDay),
  'GET /api/admin/catalog/status': CatalogStatus,
  'POST /api/admin/catalog/import-tmdb': CatalogImported,
  'POST /api/admin/catalog/rebuild-schedule': ScheduleRebuildResult,

  'GET /api/settings': Settings,
  'PUT /api/settings/general': Settings,
  'PUT /api/settings/features': Settings,
  'PUT /api/settings/notifications': Settings,
  'PUT /api/settings/payment': Settings,
  'POST /api/settings/reset': Settings,
};

module.exports = {
  endpoints,
  Movie, MovieStatus, Theater, TheaterStatus, Showtime, ShowtimeStatus, ShowtimeMovie, ShowtimeTheater, ShowtimeUpdated,
  ShowtimeSlot, MovieSummary, MovieShowtimes, TheaterShowtimes,
  Seat, SeatStatus, SeatLayout, SeatsLocked, SeatsReleased, SeatsReserved,
  Quote, Booking, BookingStatus, BookingPayment, BookingRefund, PendingBooking, BookingCancelled, PendingBookingCancelled, CheckoutSession,
  Role, PublicUser, SessionUser, Profile, PasswordChanged, ResetTokenStatus, CsrfToken,
  Promo, PromoType, Genres, Home,
  Settings, CatalogStatus, ScheduleRebuilt, CatalogImported, ScheduleRebuildResult,
  DashboardStats, RevenueDay, NameValue, TopMovie, MonthRevenue, AgeGroup, WeekdayTickets, DailyTicketSales,
  ShowtimeRevenue, MovieRevenue, HistoricalRevenueDay,
  Message, Deleted, ApiErrorBody, Health, Liveness, Readiness,
  SeatEvent, CatalogChanged, ShowtimeAvailability, AdminStatsChanged,
};
