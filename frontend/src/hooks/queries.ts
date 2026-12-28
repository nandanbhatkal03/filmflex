import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import {
  adminCatalogAPI,
  adminMoviesAPI,
  adminDashboardAPI,
  adminSettingsAPI,
  adminShowtimesAPI,
  adminTheatersAPI,
  bookingsAPI,
  homeAPI,
  moviesAPI,
  profileAPI,
  showtimesAPI,
  theatersAPI,
  type Page,
} from '@/utils/api';
import { qk } from './query-keys';

/*
 * Every server read in the app goes through these hooks. Live updates need no code
 * here: LiveQuerySync invalidates the matching keys when the server reports a change.
 */

type Params = Record<string, string | number>;

/** Next page number for useInfiniteQuery, from the API's pagination headers. */
const nextPageOf = <T,>(last: Page<T>) => (last.page < last.totalPages ? last.page + 1 : undefined);

/** Flattens an infinite query's pages into one list, with the total from the server. */
export function flattenPages<T>(data: { pages: Page<T>[] } | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((p) => p.items), total: pages.length ? pages[pages.length - 1].total : 0 };
}

// ---------- catalog ----------

export const useHome = <T = unknown>() => useQuery({ queryKey: qk.home, queryFn: () => homeAPI.getHomeData() as Promise<T> });

export const useGenres = () => useQuery<string[]>({ queryKey: qk.movies.genres, queryFn: () => moviesAPI.getGenres() });

/** Movies, one page at a time ("Load more"). */
export const useMoviePages = <T,>(params: Params, limit = 24) =>
  useInfiniteQuery({
    queryKey: qk.movies.list({ ...params, limit }),
    queryFn: ({ pageParam }) => moviesAPI.getPage<T>(pageParam, params, limit),
    initialPageParam: 1,
    getNextPageParam: nextPageOf,
    placeholderData: keepPreviousData, // keep the grid while a new search loads
  });

/** Admin movie list (newest first), one page at a time; search matches title or genre. */
export const useAdminMoviePages = <T,>(search: string, limit = 50) =>
  useInfiniteQuery({
    queryKey: qk.movies.list({ admin: true, search, limit }),
    queryFn: ({ pageParam }) => adminMoviesAPI.getPage<T>(pageParam, search ? { search } : {}, limit),
    initialPageParam: 1,
    getNextPageParam: nextPageOf,
    placeholderData: keepPreviousData,
  });

export const useMovie = <T,>(id: string | undefined) =>
  useQuery<T>({ queryKey: qk.movies.detail(id ?? ''), queryFn: () => moviesAPI.getById(id!), enabled: Boolean(id) });

export const useTheaters = <T,>(params: Params = {}) =>
  useQuery<T[]>({ queryKey: qk.theaters.list(params), queryFn: () => theatersAPI.getAll(params) });

export const useTheater = <T,>(id: string | undefined) =>
  useQuery<T>({ queryKey: qk.theaters.detail(id ?? ''), queryFn: () => theatersAPI.getById(id!), enabled: Boolean(id) });

export const useTheaterShowtimes = <T,>(id: string | undefined, date?: string) =>
  useQuery<T>({
    queryKey: qk.theaters.showtimes(id ?? '', date),
    queryFn: () => theatersAPI.getShowtimes(id!, date ? { date } : {}),
    enabled: Boolean(id),
    placeholderData: keepPreviousData, // keep the list while another date loads
  });

// ---------- showtimes ----------

export const useShowtimes = <T,>(params: Params, enabled = true) =>
  useQuery<T[]>({ queryKey: qk.showtimes.list(params), queryFn: () => showtimesAPI.getAll(params), enabled });

export const useGroupedShowtimes = <T,>(params: Params, enabled = true) =>
  useQuery<T[]>({
    queryKey: qk.showtimes.grouped(params),
    queryFn: () => showtimesAPI.getGrouped(params),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useAvailableDates = () => useQuery<string[]>({ queryKey: qk.showtimes.dates, queryFn: () => showtimesAPI.getAvailableDates() });

export const useShowtime = <T,>(id: string | undefined | null) =>
  useQuery<T>({ queryKey: qk.showtimes.detail(id ?? ''), queryFn: () => showtimesAPI.getById(id!), enabled: Boolean(id) });

// ---------- bookings and profile ----------

export const useProfile = <T,>() => useQuery<T>({ queryKey: qk.profile, queryFn: () => profileAPI.getProfile() });

/** My paid bookings, newest first, one page at a time. */
export const useMyBookingPages = <T,>(limit = 20) =>
  useInfiniteQuery({
    queryKey: [...qk.bookings.mine, limit],
    queryFn: ({ pageParam }) => bookingsAPI.getUserBookingsPage<T>(pageParam, limit),
    initialPageParam: 1,
    getNextPageParam: nextPageOf,
  });

export const useBookingByCode = <T,>(code: string | undefined) =>
  useQuery<T>({
    queryKey: qk.bookings.byCode(code ?? ''),
    queryFn: () => bookingsAPI.getBookingByConfirmationCode(code!),
    enabled: Boolean(code),
  });

// ---------- admin ----------

/** All showtimes (past and cancelled too), one numbered page at a time. */
export const useAdminShowtimePage = <T,>(page: number, search: string, limit = 50) =>
  useQuery({
    queryKey: qk.showtimes.admin({ page, search, limit }),
    queryFn: () => adminShowtimesAPI.getPage<T>(page, search ? { search } : {}, limit),
    placeholderData: keepPreviousData, // keep the table while the next page loads
  });

export const useAdminTheaters = <T,>() =>
  useQuery<T[]>({ queryKey: qk.theaters.list({ admin: true }), queryFn: () => adminTheatersAPI.getAll() });

/** Movies and theaters for the showtime form's selects. */
export const useShowtimeFormOptions = <M, T>(enabled = true) =>
  useQuery({
    queryKey: qk.admin.formOptions,
    queryFn: async () => {
      const [movies, theaters] = await Promise.all([adminShowtimesAPI.getMoviesForSelection(), adminShowtimesAPI.getTheatersForSelection()]);
      return { movies: movies as M[], theaters: theaters as T[] };
    },
    enabled,
  });

export const useCatalogStatus = () => useQuery({ queryKey: qk.admin.catalog, queryFn: () => adminCatalogAPI.getStatus() });

export const useAdminSettings = <T,>() => useQuery<T>({ queryKey: qk.admin.settings, queryFn: () => adminSettingsAPI.getAll() });

/** One dashboard figure, e.g. useDashboard('stats', adminDashboardAPI.getStats). */
export const useDashboard = <T,>(name: string, fetcher: () => Promise<T>, params?: object) =>
  useQuery<T>({ queryKey: qk.admin.dashboard(name, params), queryFn: fetcher, placeholderData: keepPreviousData });

/**
 * A write that makes cached reads stale: after it succeeds, every query under
 * `keys` is invalidated, and mutateAsync resolves once the visible ones refetched.
 */
export function useInvalidatingMutation<TVars, TData = unknown>(mutationFn: (vars: TVars) => Promise<TData>, keys: QueryKey[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

export { adminDashboardAPI };
