import axios, { type AxiosError, type AxiosResponse } from 'axios';
import type {
  AgeGroup, ApiErrorBody, Booking, BookingBody, BookingCancelled, CatalogImported, CatalogStatus, ChangePasswordBody,
  CheckoutBody, CheckoutSession, DailyTicketSales, DashboardStats, Deleted, FeatureSettingsBody, ForgotPasswordBody,
  GeneralSettingsBody, Genres, HistoricalRevenueDay, Home, LoginBody, Message, MonthRevenue, Movie, MovieBody, MovieQuery,
  MovieRevenue, MovieShowtimes, MovieUpdateBody, NameValue, NotificationSettingsBody, OptionalDateRangeQuery, PasswordChanged,
  PendingBooking, PendingBookingCancelled, Profile, Promo, PublicUser, Quote, QuoteBody, RegisterBody, ResetPasswordBody, ResetTokenStatus,
  RevenueDay, ScheduleRebuildResult, SeatLayout, SeatsBody, SeatsLocked, SeatsReleased, SessionUser, Settings, Showtime,
  ShowtimeBody, ShowtimeQuery, ShowtimeRevenue, ShowtimeUpdateBody, ShowtimeUpdated, Theater, TheaterBody, TheaterQuery,
  TheaterShowtimes, TheaterShowtimesQuery, TheaterUpdateBody, TopMovie, UpdateProfileBody, WeekdayTickets,
} from '@/types/api.generated';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Use the admin session (sends X-Auth-Scope: admin). Defaults from the URL. */
    adminScope?: boolean;
    /** Set on the one retry after a stale CSRF token. */
    csrfRetried?: boolean;
  }
}

// Create axios instance with base URL
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
/** Origin of the backend (for Socket.IO), e.g. http://localhost:5000 */
// VITE_API_URL may be relative ("/api" behind the Docker nginx proxy): resolve it against the page.
export const API_ORIGIN = new URL(API_URL, window.location.href).origin;

/*
 * Sessions live in HttpOnly cookies the API sets (ff_user for customers, ff_admin for
 * admins), so page scripts never see a token. Every unsafe request also carries the
 * CSRF token in X-CSRF-Token; it is kept in memory only. localStorage keeps just the
 * non-secret profile ("user" / "adminUser") so the header can render before the
 * session check finishes.
 */
const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

const WRITE_METHODS = ['post', 'put', 'patch', 'delete'];

/** Requests that use the admin session: dashboard, settings and catalog changes. */
const isAdminRequest = (url = '', method = 'get') =>
  url.startsWith('/admin') ||
  url.startsWith('/settings') ||
  (WRITE_METHODS.includes(method) && /^\/(movies|theaters|showtimes)(\/[a-f0-9]{24})?$/i.test(url));

// Bearer tokens that older versions kept in localStorage are dead now (the API reads
// only cookies); remove them so no token stays readable by page scripts.
localStorage.removeItem('token');
localStorage.removeItem('adminToken');

let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;

const rememberCsrf = (data: unknown) => {
  if (data && typeof data === 'object' && 'csrfToken' in data && typeof data.csrfToken === 'string') csrfToken = data.csrfToken;
};

/** The CSRF token, fetched once per page load (login and session responses refresh it). */
const getCsrfToken = async (): Promise<string> => {
  if (csrfToken) return csrfToken;
  if (!csrfRequest) {
    csrfRequest = axios
      .get<{ csrfToken: string }>(`${API_URL}/csrf`, { withCredentials: true })
      .then((res) => (csrfToken = res.data.csrfToken))
      .finally(() => {
        csrfRequest = null;
      });
  }
  return csrfRequest;
};

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (config.adminScope === undefined) config.adminScope = isAdminRequest(config.url, method);
  if (config.adminScope) config.headers['X-Auth-Scope'] = 'admin';
  if (WRITE_METHODS.includes(method)) config.headers['X-CSRF-Token'] = await getCsrfToken();
  return config;
});

const clearStoredSession = (admin: boolean) => {
  localStorage.removeItem(admin ? 'adminUser' : 'user');
};

api.interceptors.response.use(
  (response) => {
    rememberCsrf(response.data);
    return response;
  },
  async (error: AxiosError<ApiErrorBody>) => {
    const status = error.response?.status;
    const config = error.config;
    if (!config) return Promise.reject(error);
    // A stale CSRF token (e.g. the cookie expired): fetch a fresh one and retry once.
    if (status === 403 && /CSRF/i.test(error.response?.data?.message || '') && !config.csrfRetried) {
      csrfToken = null;
      config.csrfRetried = true;
      return api.request(config);
    }
    // An expired or revoked session (e.g. after a password change elsewhere) sends the user back to login.
    const isAuthCall = /\/users(\/admin)?\/(login|session|logout)$/.test(config.url || '');
    if (status === 401 && !isAuthCall) {
      const admin = Boolean(config.adminScope);
      const hadSession = Boolean(localStorage.getItem(admin ? 'adminUser' : 'user'));
      clearStoredSession(admin);
      window.dispatchEvent(new CustomEvent('ff:session-ended', { detail: { admin } }));
      if (hadSession) {
        if (admin && window.location.pathname.startsWith('/admin')) window.location.assign('/login');
        if (!admin && !window.location.pathname.startsWith('/login')) window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

/** One page of a list endpoint. The API sends the metadata in X-Total-Count / X-Page / X-Per-Page / X-Total-Pages. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

const toPage = <T>(response: AxiosResponse<T[]>): Page<T> => {
  const h = response.headers;
  const num = (name: string, fallback: number) => {
    const n = Number(h[name]);
    return Number.isFinite(n) && h[name] !== undefined ? n : fallback;
  };
  return {
    items: response.data,
    total: num('x-total-count', response.data.length),
    page: num('x-page', 1),
    perPage: num('x-per-page', response.data.length),
    totalPages: num('x-total-pages', 1),
  };
};

/** The response body of a request. */
const body = <T>(request: Promise<AxiosResponse<T>>) => request.then((r) => r.data);

/** Status and body of a failed request. No status means no response (offline, server down). */
export function apiErrorOf(error: unknown): { status?: number; body?: ApiErrorBody } {
  if (!axios.isAxiosError<ApiErrorBody>(error)) return {};
  return { status: error.response?.status, body: error.response?.data };
}

/** The server's error message, for toasts. */
export const apiErrorMessage = (error: unknown, fallback = 'Something went wrong. Please try again.') =>
  (axios.isAxiosError<ApiErrorBody>(error) && error.response?.data?.message) || fallback;

/** The profile part of a login/session response (the CSRF token stays in memory only). */
const profileOnly = ({ csrfToken: _csrf, ...user }: SessionUser): PublicUser => user;

const storedUser = (key: 'user' | 'adminUser'): PublicUser | null => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
};

// Auth API
export const authAPI = {
  register: async (userData: RegisterBody) => {
    // The register page sends people to the login page afterwards, so the UI does not
    // treat them as logged in yet (the cookie the API set is replaced at login).
    return profileOnly(await body(api.post<SessionUser>('/users', userData)));
  },

  login: async (userData: LoginBody) => {
    const user = profileOnly(await body(api.post<SessionUser>('/users/login', userData)));
    localStorage.setItem('user', JSON.stringify(user));
    return user;
  },

  adminLogin: async (userData: LoginBody) => {
    const user = profileOnly(await body(api.post<SessionUser>('/users/admin/login', userData, { adminScope: true })));
    localStorage.setItem('adminUser', JSON.stringify(user));
    return user;
  },

  /** Asks the API whether the session cookie is still valid. Resolves to the user, or null. */
  restoreSession: async (admin = false): Promise<PublicUser | null> => {
    try {
      const user = profileOnly(await body(api.get<SessionUser>('/users/session', { adminScope: admin })));
      localStorage.setItem(admin ? 'adminUser' : 'user', JSON.stringify(user));
      return user;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearStoredSession(admin);
        return null;
      }
      throw error; // offline or server error: keep what we have
    }
  },

  logout: async () => {
    clearStoredSession(false);
    await api.post('/users/logout', {}, { adminScope: false }).catch(() => {});
  },

  adminLogout: async () => {
    clearStoredSession(true);
    await api.post('/users/logout', {}, { adminScope: true }).catch(() => {});
  },

  getCurrentUser: () => storedUser('user'),
  getCurrentAdmin: () => storedUser('adminUser'),
};

// Profile API
export const profileAPI = {
  getProfile: () => body(api.get<Profile>('/users/profile')),

  updateProfile: async (userData: UpdateProfileBody) => {
    const profile = await body(api.put<Profile>('/users/profile', userData));
    // Keep the stored header profile in step (name, email and phone may have changed).
    const { _id, name, email, phone, role } = profile;
    localStorage.setItem('user', JSON.stringify({ _id, name, email, phone, role } satisfies PublicUser));
    return profile;
  },

  /** Other sessions are logged out by the server; this one gets a fresh cookie. */
  changePassword: (passwordData: ChangePasswordBody) => body(api.put<PasswordChanged>('/users/profile/password', passwordData)),
};

// Movies API
export const moviesAPI = {
  /** One page of movies; `search`, `status`, `genre` and `sort` filter on the server. */
  getPage: async (page: number, params: MovieQuery = {}, limit = 24) =>
    toPage(await api.get<Movie[]>('/movies', { params: { ...params, page, limit } })),
  getById: (id: string) => body(api.get<Movie>(`/movies/${id}`)),
  getGenres: () => body(api.get<Genres>('/movies/genres')),
};

// Theaters API
export const theatersAPI = {
  getAll: (params: TheaterQuery = {}) => body(api.get<Theater[]>('/theaters', { params })),
  getById: (id: string) => body(api.get<Theater>(`/theaters/${id}`)),
  /** The theater's shows on one day (today by default), grouped by movie. */
  getShowtimes: (id: string, params: TheaterShowtimesQuery = {}) => body(api.get<MovieShowtimes[]>(`/theaters/${id}/showtimes`, { params })),
};

// Showtimes API
export const showtimesAPI = {
  getAll: (params: ShowtimeQuery = {}) => body(api.get<Showtime[]>('/showtimes', { params: { ...params, grouped: 'false' } })),
  getById: (id: string) => body(api.get<Showtime>(`/showtimes/${id}`)),
  /** One day of shows (today by default), grouped by theater and movie. */
  getGrouped: (params: ShowtimeQuery = {}) => body(api.get<TheaterShowtimes[]>('/showtimes', { params: { ...params, grouped: 'true' } })),
  getAvailableDates: () => body(api.get<string[]>('/showtimes/available-dates')),
  getSeatLayout: (showtimeId: string) => body(api.get<SeatLayout>(`/showtimes/${showtimeId}/seats`)),
  lockSeats: (showtimeId: string, seats: string[]) =>
    body(api.post<SeatsLocked>(`/showtimes/${showtimeId}/lock-seats`, { seats } satisfies SeatsBody)),
  releaseSeats: (showtimeId: string, seats: string[]) =>
    body(api.post<SeatsReleased>(`/showtimes/${showtimeId}/release-seats`, { seats } satisfies SeatsBody)),
};

// Bookings API
export const bookingsAPI = {
  /** One page of my paid bookings, newest first. */
  getUserBookingsPage: async (page: number, limit = 20) => toPage(await api.get<Booking[]>('/bookings', { params: { page, limit } })),
  /** Server-calculated price breakdown (the same formula the booking uses). */
  getQuote: (data: QuoteBody) => body(api.post<Quote>('/bookings/quote', data)),
  /** A pending booking; it is paid on Stripe Checkout and confirmed by the server's webhook. */
  createPendingBooking: (bookingData: BookingBody) => body(api.post<PendingBooking>('/bookings/pending', bookingData)),
  /** Starts (or resumes) Stripe Checkout for a pending booking. */
  createCheckoutSession: (bookingId: string) =>
    body(api.post<CheckoutSession>('/payments/checkout-session', { bookingId } satisfies CheckoutBody)),
  /** Cancels a pending booking when payment fails or is abandoned. */
  cancelPendingBooking: (bookingId: string) => body(api.put<PendingBookingCancelled>(`/bookings/${bookingId}/cancel-pending`)),
  getBookingById: (id: string) => body(api.get<Booking>(`/bookings/${id}`)),
  cancelBooking: (id: string) => body(api.put<BookingCancelled>(`/bookings/${id}/cancel`)),
  getBookingByConfirmationCode: (code: string) => body(api.get<Booking>(`/bookings/confirmation/${code}`)),
};

// Admin Movies API
export const adminMoviesAPI = {
  getPage: async (page: number, params: MovieQuery = {}, limit = 50) =>
    toPage(await api.get<Movie[]>('/movies', { params: { sort: 'newest', ...params, page, limit } })),
  create: (movieData: MovieBody) => body(api.post<Movie>('/movies', movieData)),
  update: (id: string, movieData: MovieUpdateBody) => body(api.put<Movie>(`/movies/${id}`, movieData)),
  delete: (id: string) => body(api.delete<Deleted>(`/movies/${id}`)),
};

// Admin: TMDB import and the automatic schedule
export const adminCatalogAPI = {
  getStatus: () => body(api.get<CatalogStatus>('/admin/catalog/status')),
  /** Imports now-playing and upcoming movies from TMDB, then gives them shows. */
  importTmdb: () => body(api.post<CatalogImported>('/admin/catalog/import-tmdb', {}, { timeout: 120000 })),
  /** Regenerates automatic shows that nobody has booked, so new movies get screen time. */
  rebuildSchedule: () => body(api.post<ScheduleRebuildResult>('/admin/catalog/rebuild-schedule')),
};

// Admin Dashboard API
export const adminDashboardAPI = {
  getStats: () => body(api.get<DashboardStats>('/admin/dashboard/stats')),
  getRevenueData: () => body(api.get<RevenueDay[]>('/admin/dashboard/revenue')),
  getGenreData: () => body(api.get<NameValue[]>('/admin/dashboard/genres')),
  getTheaterOccupancy: () => body(api.get<NameValue[]>('/admin/dashboard/theater-occupancy')),
  getTopMovies: () => body(api.get<TopMovie[]>('/admin/dashboard/top-movies')),
  getMonthlyRevenue: () => body(api.get<MonthRevenue[]>('/admin/dashboard/monthly-revenue')),
  getAudienceDemographics: () => body(api.get<AgeGroup[]>('/admin/dashboard/demographics')),
  getWeeklyTrends: () => body(api.get<WeekdayTickets[]>('/admin/dashboard/weekly-trends')),
  getDailyTicketSales: (dateRange?: OptionalDateRangeQuery) =>
    body(api.get<DailyTicketSales[]>('/admin/dashboard/daily-ticket-sales', { params: dateRange })),
  getMovieRevenue: (dateRange?: OptionalDateRangeQuery) => body(api.get<MovieRevenue[]>('/admin/dashboard/movie-revenue', { params: dateRange })),
  getShowtimeRevenue: (dateRange?: OptionalDateRangeQuery) =>
    body(api.get<ShowtimeRevenue[]>('/admin/dashboard/showtime-revenue', { params: dateRange })),
  getHistoricalRevenue: () => body(api.get<HistoricalRevenueDay[]>('/admin/dashboard/historical-revenue')),
};

// Home API
export const homeAPI = {
  /** All home page data in a single request. */
  getHomeData: () => body(api.get<Home>('/home')),
  /** Current promotional offers. */
  getPromos: () => body(api.get<Promo[]>('/home/promos')),
};

// Admin Showtimes API
export const adminShowtimesAPI = {
  /** One page of every showtime (past and cancelled included); `search` matches movie title or theater name. */
  getPage: async (page: number, params: ShowtimeQuery = {}, limit = 50) =>
    toPage(await api.get<Showtime[]>('/showtimes', { params: { all: 'true', ...params, page, limit } })),
  create: (showtimeData: ShowtimeBody) => body(api.post<Showtime>('/showtimes', showtimeData)),
  update: (id: string, showtimeData: ShowtimeUpdateBody) => body(api.put<ShowtimeUpdated>(`/showtimes/${id}`, showtimeData)),
  delete: (id: string) => body(api.delete<Deleted>(`/showtimes/${id}`)),
  /** Movies for the showtime form's select. */
  getMoviesForSelection: () => body(api.get<Movie[]>('/movies', { params: { status: 'active' } satisfies MovieQuery })),
  /** Theaters for the showtime form's select. */
  getTheatersForSelection: () => body(api.get<Theater[]>('/theaters')),
};

// Admin Theaters API
export const adminTheatersAPI = {
  getAll: (params: TheaterQuery = {}) => body(api.get<Theater[]>('/theaters', { params })),
  create: (theaterData: TheaterBody) => body(api.post<Theater>('/theaters', theaterData)),
  update: (id: string, theaterData: TheaterUpdateBody) => body(api.put<Theater>(`/theaters/${id}`, theaterData)),
  delete: (id: string) => body(api.delete<Deleted>(`/theaters/${id}`)),
};

// Admin Settings API
export const adminSettingsAPI = {
  getAll: () => body(api.get<Settings>('/settings')),
  updateGeneralSettings: (settingsData: GeneralSettingsBody) => body(api.put<Settings>('/settings/general', settingsData)),
  updateFeatureToggles: (featureToggles: FeatureSettingsBody['featureToggles']) =>
    body(api.put<Settings>('/settings/features', { featureToggles } satisfies FeatureSettingsBody)),
  updateNotificationSettings: (data: NotificationSettingsBody) => body(api.put<Settings>('/settings/notifications', data)),
  /** Back to the defaults. */
  resetSettings: () => body(api.post<Settings>('/settings/reset')),
};

// Password Reset API
export const passwordResetAPI = {
  /** Emails a reset link (the answer is the same whether or not the email exists). */
  forgotPassword: (email: string) => body(api.post<Message>('/password/forgot', { email } satisfies ForgotPasswordBody)),
  validateToken: (token: string) => body(api.get<ResetTokenStatus>(`/password/validate/${token}`)),
  resetPassword: (token: string, password: string) =>
    body(api.post<Message>('/password/reset', { token, password } satisfies ResetPasswordBody)),
};

export default api;
