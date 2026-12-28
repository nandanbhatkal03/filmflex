/**
 * Query keys, grouped so one invalidation can refresh a whole family
 * (e.g. every ['showtimes', ...] query when a show changes).
 */
export const qk = {
  home: ['home'] as const,
  movies: {
    all: ['movies'] as const,
    list: (params: object) => ['movies', 'list', params] as const,
    detail: (id: string) => ['movies', 'detail', id] as const,
    genres: ['movies', 'genres'] as const,
  },
  theaters: {
    all: ['theaters'] as const,
    list: (params: object) => ['theaters', 'list', params] as const,
    detail: (id: string) => ['theaters', 'detail', id] as const,
    showtimes: (id: string, date?: string) => ['theaters', 'showtimes', id, date ?? ''] as const,
  },
  showtimes: {
    all: ['showtimes'] as const,
    list: (params: object) => ['showtimes', 'list', params] as const,
    grouped: (params: object) => ['showtimes', 'grouped', params] as const,
    dates: ['showtimes', 'dates'] as const,
    detail: (id: string) => ['showtimes', 'detail', id] as const,
    seats: (id: string) => ['showtimes', 'seats', id] as const,
    admin: (params: object) => ['showtimes', 'admin', params] as const,
  },
  bookings: {
    all: ['bookings'] as const,
    mine: ['bookings', 'mine'] as const,
    byCode: (code: string) => ['bookings', 'code', code] as const,
    detail: (id: string) => ['bookings', 'detail', id] as const,
  },
  profile: ['profile'] as const,
  admin: {
    all: ['admin'] as const,
    dashboard: (name: string, params?: object) => ['admin', 'dashboard', name, params ?? {}] as const,
    catalog: ['admin', 'catalog'] as const,
    settings: ['admin', 'settings'] as const,
    formOptions: ['admin', 'form-options'] as const,
  },
};
