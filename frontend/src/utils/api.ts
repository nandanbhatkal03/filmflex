import axios from 'axios';

// Create axios instance with base URL
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
/** Origin of the backend (for Socket.IO), e.g. http://localhost:5000 */
export const API_ORIGIN = new URL(API_URL).origin;

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const WRITE_METHODS = ['post', 'put', 'delete'];

/** Requests that need the admin token: dashboard, settings and catalog changes. */
const isAdminRequest = (url = '', method = 'get') =>
  url.startsWith('/admin') ||
  url.startsWith('/settings') ||
  (WRITE_METHODS.includes(method) && /^\/(movies|theaters|showtimes)(\/[a-f0-9]{24})?$/i.test(url));

// Add request interceptor to include auth token in headers
api.interceptors.request.use(
  (config) => {
    const admin = isAdminRequest(config.url, config.method);
    const token = localStorage.getItem(admin ? 'adminToken' : 'token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    (config as any).usedAdminToken = admin;
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// An expired or revoked session (e.g. after a password change elsewhere) sends the user back to login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const config = error.config || {};
    const isLoginCall = /\/users(\/admin)?\/login$/.test(config.url || '');
    const sentToken = Boolean(config.headers?.Authorization);
    if (status === 401 && sentToken && !isLoginCall) {
      if (config.usedAdminToken) {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUser');
        if (window.location.pathname.startsWith('/admin')) window.location.assign('/login');
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

/** The server's error message, for toasts. */
export const apiErrorMessage = (error: any, fallback = 'Something went wrong. Please try again.') =>
  error?.response?.data?.message || fallback;

// Auth API
export const authAPI = {
  register: async (userData: { name: string; email: string; password: string }) => {
    const response = await api.post('/users', userData);
    return response.data;
  },
  
  login: async (userData: { email: string; password: string }) => {
    const response = await api.post('/users/login', userData);
    if (response.data.token) {
      const { token, ...user } = response.data;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
    }
    return response.data;
  },

  adminLogin: async (userData: { email: string; password: string }) => {
    const response = await api.post('/users/admin/login', userData);
    if (response.data.token) {
      const { token, ...admin } = response.data;
      localStorage.setItem('adminToken', token);
      localStorage.setItem('adminUser', JSON.stringify(admin));
    }
    return response.data;
  },
  
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
  
  adminLogout: () => {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');
  },
  
  getCurrentUser: () => {
    const userStr = localStorage.getItem('user');
    if (userStr) return JSON.parse(userStr);
    return null;
  },
  
  getCurrentAdmin: () => {
    const adminStr = localStorage.getItem('adminUser');
    if (adminStr) return JSON.parse(adminStr);
    return null;
  }
};

// Profile API
export const profileAPI = {
  getProfile: async () => {
    const response = await api.get('/users/profile');
    return response.data;
  },
  
  updateProfile: async (userData: any) => {
    const response = await api.put('/users/profile', userData);
    // Update local storage with new user data
    if (response.data) {
      const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
      const updatedUser = { ...currentUser, ...response.data };
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
    return response.data;
  },
  
  changePassword: async (passwordData: {
    currentPassword: string;
    newPassword: string;
  }) => {
    const response = await api.put('/users/profile/password', passwordData);
    // Other sessions are logged out by the server; keep this one with the new token.
    if (response.data?.token) {
      localStorage.setItem('token', response.data.token);
    }
    return response.data;
  }
};

// Movies API
export const moviesAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/movies', { params });
    return response.data;
  },
  
  getById: async (id: string) => {
    const response = await api.get(`/movies/${id}`);
    return response.data;
  },
  
  getGenres: async () => {
    const response = await api.get('/movies/genres');
    return response.data;
  }
};

// Theaters API
export const theatersAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/theaters', { params });
    return response.data;
  },
  
  getById: async (id: string) => {
    const response = await api.get(`/theaters/${id}`);
    return response.data;
  },
  
  getShowtimes: async (id: string, params = {}) => {
    const response = await api.get(`/theaters/${id}/showtimes`, { params });
    return response.data;
  }
};

// Showtimes API
export const showtimesAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/showtimes', { params });
    return response.data;
  },
  
  getById: async (id: string) => {
    const response = await api.get(`/showtimes/${id}`);
    return response.data;
  },
  
  getGrouped: async (params = {}) => {
    const response = await api.get('/showtimes', { 
      params: { ...params, grouped: true } 
    });
    return response.data;
  },
  
  getAvailableDates: async () => {
    const response = await api.get('/showtimes/available-dates');
    return response.data;
  },
  
  getByDateRange: async (startDate: string, endDate: string) => {
    const response = await api.get('/showtimes/date-range', { 
      params: { startDate, endDate } 
    });
    return response.data;
  },
  
  // Seat selection related endpoints
  getSeatLayout: async (showtimeId: string) => {
    try {
      console.log(`Requesting seat layout for showtime: ${showtimeId}`);
      const response = await api.get(`/showtimes/${showtimeId}/seats`);
      console.log('Seat layout API response:', response.data);
      return response.data;
    } catch (error) {
      console.error('Error in getSeatLayout API call:', error);
      throw error;
    }
  },
  
  lockSeats: async (showtimeId: string, seats: string[]) => {
    const response = await api.post(`/showtimes/${showtimeId}/lock-seats`, { seats });
    return response.data;
  },
  
  releaseSeats: async (showtimeId: string, seats: string[]) => {
    const response = await api.post(`/showtimes/${showtimeId}/release-seats`, { seats });
    return response.data;
  },
  
  reserveSeats: async (showtimeId: string, seats: string[]) => {
    const response = await api.post(`/showtimes/${showtimeId}/reserve-seats`, { seats });
    return response.data;
  }
};

// Bookings API
export const bookingsAPI = {
  getUserBookings: async () => {
    const response = await api.get('/bookings');
    return response.data;
  },

  // Server-calculated price breakdown (the same formula the booking uses)
  getQuote: async (data: { showtimeId: string; seats: string[]; promoCode?: string | null }) => {
    const response = await api.post('/bookings/quote', data);
    return response.data;
  },
  
  createBooking: async (bookingData: any) => {
    const response = await api.post('/bookings', bookingData);
    return response.data;
  },
  
  // Create a pending booking; it is paid on Stripe Checkout and confirmed by the server's webhook
  createPendingBooking: async (bookingData: any) => {
    const response = await api.post('/bookings/pending', bookingData);
    return response.data;
  },
  
  // Start (or resume) Stripe Checkout for a pending booking. Returns { url, sessionId, holdExpiresAt }.
  createCheckoutSession: async (bookingId: string) => {
    const response = await api.post('/payments/checkout-session', { bookingId });
    return response.data as { url: string; sessionId: string; holdExpiresAt: string; bookingId: string };
  },
  
  // Cancel a pending booking if payment fails or is cancelled
  cancelPendingBooking: async (bookingId: string) => {
    const response = await api.put(`/bookings/${bookingId}/cancel-pending`);
    return response.data;
  },
  
  getBookingById: async (id: string) => {
    const response = await api.get(`/bookings/${id}`);
    return response.data;
  },
  
  cancelBooking: async (id: string) => {
    const response = await api.put(`/bookings/${id}/cancel`);
    return response.data;
  },
  
  // For non-authenticated users (guest checkout)
  createGuestBooking: async (bookingData: any) => {
    const response = await api.post('/bookings/guest', bookingData);
    return response.data;
  },
  
  getBookingByConfirmationCode: async (code: string) => {
    const response = await api.get(`/bookings/confirmation/${code}`);
    return response.data;
  }
};

// Admin Movies API
export const adminMoviesAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/movies', { params });
    return response.data;
  },
  
  getById: async (id: string) => {
    const response = await api.get(`/movies/${id}`);
    return response.data;
  },
  
  create: async (movieData: any) => {
    const response = await api.post('/movies', movieData);
    return response.data;
  },
  
  update: async (id: string, movieData: any) => {
    const response = await api.put(`/movies/${id}`, movieData);
    return response.data;
  },
  
  delete: async (id: string) => {
    const response = await api.delete(`/movies/${id}`);
    return response.data;
  },
  
  getGenres: async () => {
    const response = await api.get('/movies/genres');
    return response.data;
  }
};

// Admin: TMDB import and the automatic schedule
export type CatalogStatus = { tmdbConfigured: boolean; tmdbRegion: string; tmdbSyncHours: number; autoScheduleDays: number };
export const adminCatalogAPI = {
  getStatus: async (): Promise<CatalogStatus> => (await api.get('/admin/catalog/status')).data,
  /** Imports now-playing and upcoming movies from TMDB, then gives them shows. */
  importTmdb: async () => (await api.post('/admin/catalog/import-tmdb', {}, { timeout: 120000 })).data,
  /** Regenerates automatic shows that nobody has booked, so new movies get screen time. */
  rebuildSchedule: async () => (await api.post('/admin/catalog/rebuild-schedule')).data,
};

// Admin Dashboard API
export const adminDashboardAPI = {
  getRevenueData: async () => {
    const response = await api.get('/admin/dashboard/revenue');
    return response.data;
  },
  
  getStats: async () => {
    const response = await api.get('/admin/dashboard/stats');
    return response.data;
  },
  
  getGenreData: async () => {
    const response = await api.get('/admin/dashboard/genres');
    return response.data;
  },
  
  getTheaterOccupancy: async () => {
    const response = await api.get('/admin/dashboard/theater-occupancy');
    return response.data;
  },
  
  getTopMovies: async () => {
    const response = await api.get('/admin/dashboard/top-movies');
    return response.data;
  },
  
  getMonthlyRevenue: async () => {
    const response = await api.get('/admin/dashboard/monthly-revenue');
    return response.data;
  },
  
  getAudienceDemographics: async () => {
    const response = await api.get('/admin/dashboard/demographics');
    return response.data;
  },
  
  getWeeklyTrends: async () => {
    const response = await api.get('/admin/dashboard/weekly-trends');
    return response.data;
  },
  
  getDailyTicketSales: async (dateRange?: { startDate?: string; endDate?: string }) => {
    const response = await api.get('/admin/dashboard/daily-ticket-sales', { params: dateRange });
    return response.data;
  },
  
  getMovieRevenue: async (dateRange?: { startDate?: string; endDate?: string }) => {
    const response = await api.get('/admin/dashboard/movie-revenue', { params: dateRange });
    return response.data;
  },
  
  getShowtimeRevenue: async (dateRange?: { startDate?: string; endDate?: string }) => {
    const response = await api.get('/admin/dashboard/showtime-revenue', { params: dateRange });
    return response.data;
  },
  
  getHistoricalRevenue: async () => {
    const response = await api.get('/admin/dashboard/historical-revenue');
    return response.data;
  }
};

// Home API
export const homeAPI = {
  // Get all home page data in a single request
  getHomeData: async () => {
    const response = await api.get('/home');
    return response.data;
  },
  
  // Get featured movies for home page
  getFeaturedMovies: async () => {
    const response = await api.get('/home/featured');
    return response.data;
  },
  
  // Get now playing movies for home page
  getNowPlayingMovies: async () => {
    const response = await api.get('/home/now-playing');
    return response.data;
  },
  
  // Get all movie genres
  getGenres: async () => {
    const response = await api.get('/home/genres');
    return response.data;
  },
  
  // Get promotional offers
  getPromos: async () => {
    const response = await api.get('/home/promos');
    return response.data;
  }
};

// Admin Showtimes API
export const adminShowtimesAPI = {
  // Admins see every showtime, including past and cancelled ones
  getAll: async (params = {}) => {
    const response = await api.get('/showtimes', { params: { all: 'true', ...params } });
    return response.data;
  },
  
  getById: async (id: string) => {
    const response = await api.get(`/showtimes/${id}`);
    return response.data;
  },
  
  create: async (showtimeData: any) => {
    const response = await api.post('/showtimes', showtimeData);
    return response.data;
  },
  
  update: async (id: string, showtimeData: any) => {
    const response = await api.put(`/showtimes/${id}`, showtimeData);
    return response.data;
  },
  
  delete: async (id: string) => {
    const response = await api.delete(`/showtimes/${id}`);
    return response.data;
  },
  
  // Get all movies for dropdown selection
  getMoviesForSelection: async () => {
    const response = await api.get('/movies', { params: { status: 'active' } });
    return response.data;
  },
  
  // Get all theaters for dropdown selection
  getTheatersForSelection: async () => {
    const response = await api.get('/theaters');
    return response.data;
  }
};

// Admin Theaters API
export const adminTheatersAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/theaters', { params });
    return response.data;
  },
  
  getById: async (id: string) => {
    const response = await api.get(`/theaters/${id}`);
    return response.data;
  },
  
  create: async (theaterData: any) => {
    const response = await api.post('/theaters', theaterData);
    return response.data;
  },
  
  update: async (id: string, theaterData: any) => {
    const response = await api.put(`/theaters/${id}`, theaterData);
    return response.data;
  },
  
  delete: async (id: string) => {
    const response = await api.delete(`/theaters/${id}`);
    return response.data;
  }
};

// Admin Settings API
export const adminSettingsAPI = {
  // Get all settings
  getAll: async () => {
    const response = await api.get('/settings');
    return response.data;
  },
  
  // Update general settings
  updateGeneralSettings: async (settingsData: any) => {
    const response = await api.put('/settings/general', settingsData);
    return response.data;
  },
  
  // Update feature toggles
  updateFeatureToggles: async (featureToggles: any) => {
    const response = await api.put('/settings/features', { featureToggles });
    return response.data;
  },
  
  // Update notification settings
  updateNotificationSettings: async (data: any) => {
    const response = await api.put('/settings/notifications', data);
    return response.data;
  },
  
  // Update payment settings
  updatePaymentSettings: async (paymentSettings: any) => {
    const response = await api.put('/settings/payment', { paymentSettings });
    return response.data;
  },
  
  // Reset settings to defaults
  resetSettings: async () => {
    const response = await api.post('/settings/reset');
    return response.data;
  }
};

// Password Reset API
export const passwordResetAPI = {
  // Request password reset email
  forgotPassword: async (email: string) => {
    const response = await api.post('/password/forgot', { email });
    return response.data;
  },
  
  // Validate reset token
  validateToken: async (token: string) => {
    const response = await api.get(`/password/validate/${token}`);
    return response.data;
  },
  
  // Reset password with token
  resetPassword: async (token: string, password: string) => {
    const response = await api.post('/password/reset', { token, password });
    return response.data;
  }
};

export default api;
