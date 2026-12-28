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
import type { MovieQuery, ShowtimeQuery, TheaterQuery } from '@/types/api.generated';
import { qk } from './query-keys';

/*
 * Every server read in the app goes through these hooks. Live updates need no code
 * here: LiveQuerySync invalidates the matching keys when the server reports a change.
 */

/** Next page number for useInfiniteQuery, from the API's pagination headers. */
const nextPageOf = <T,>(last: Page<T>) => (last.page < last.totalPages ? last.page + 1 : undefined);

/** Flattens an infinite query's pages into one list, with the total from the server. */
export function flattenPages<T>(data: { pages: Page<T>[] } | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((p) => p.items), total: pages.length ? pages[pages.length - 1].total : 0 };
}

// ---------- catalog ----------

export const useHome = () => useQuery({ queryKey: qk.home, queryFn: homeAPI.getHomeData });

export const useGenres = () => useQuery({ queryKey: qk.movies.genres, queryFn: moviesAPI.getGenres });

/** Movies, one page at a time ("Load more"). */
export const useMoviePages = (params: MovieQuery, limit = 24) =>
  useInfiniteQuery({
    queryKey: qk.movies.list({ ...params, limit }),
    queryFn: ({ pageParam }) => moviesAPI.getPage(pageParam, params, limit),
    initialPageParam: 1,
    getNextPageParam: nextPageOf,
    placeholderData: keepPreviousData, // keep the grid while a new search loads
  });

/** Admin movie list (newest first), one page at a time; search matches title or genre. */
export const useAdminMoviePages = (search: string, limit = 50) =>
  useInfiniteQuery({
    queryKey: qk.movies.list({ admin: true, search, limit }),
    queryFn: ({ pageParam }) => adminMoviesAPI.getPage(pageParam, search ? { search } : {}, limit),
    initialPageParam: 1,
    getNextPageParam: nextPageOf,
    placeholderData: keepPreviousData,
  });

export const useMovie = (id: string | undefined) =>
  useQuery({ queryKey: qk.movies.detail(id ?? ''), queryFn: () => moviesAPI.getById(id!), enabled: Boolean(id) });

export const useTheaters = (params: TheaterQuery = {}) =>
  useQuery({ queryKey: qk.theaters.list(params), queryFn: () => theatersAPI.getAll(params) });

export const useTheater = (id: string | undefined) =>
  useQuery({ queryKey: qk.theaters.detail(id ?? ''), queryFn: () => theatersAPI.getById(id!), enabled: Boolean(id) });

export const useTheaterShowtimes = (id: string | undefined, date?: string) =>
  useQuery({
    queryKey: qk.theaters.showtimes(id ?? '', date),
    queryFn: () => theatersAPI.getShowtimes(id!, date ? { date } : {}),
    enabled: Boolean(id),
    placeholderData: keepPreviousData, // keep the list while another date loads
  });

// ---------- showtimes ----------

export const useShowtimes = (params: ShowtimeQuery, enabled = true) =>
  useQuery({ queryKey: qk.showtimes.list(params), queryFn: () => showtimesAPI.getAll(params), enabled });

export const useGroupedShowtimes = (params: ShowtimeQuery, enabled = true) =>
  useQuery({
    queryKey: qk.showtimes.grouped(params),
    queryFn: () => showtimesAPI.getGrouped(params),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useAvailableDates = () => useQuery({ queryKey: qk.showtimes.dates, queryFn: showtimesAPI.getAvailableDates });

export const useShowtime = (id: string | undefined | null) =>
  useQuery({ queryKey: qk.showtimes.detail(id ?? ''), queryFn: () => showtimesAPI.getById(id!), enabled: Boolean(id) });

// ---------- bookings and profile ----------

export const useProfile = () => useQuery({ queryKey: qk.profile, queryFn: profileAPI.getProfile });

/** My paid bookings, newest first, one page at a time. */
export const useMyBookingPages = (limit = 20) =>
  useInfiniteQuery({
    queryKey: [...qk.bookings.mine, limit],
    queryFn: ({ pageParam }) => bookingsAPI.getUserBookingsPage(pageParam, limit),
    initialPageParam: 1,
    getNextPageParam: nextPageOf,
  });

export const useBookingByCode = (code: string | undefined) =>
  useQuery({
    queryKey: qk.bookings.byCode(code ?? ''),
    queryFn: () => bookingsAPI.getBookingByConfirmationCode(code!),
    enabled: Boolean(code),
  });

// ---------- admin ----------

/** All showtimes (past and cancelled too), one numbered page at a time. */
export const useAdminShowtimePage = (page: number, search: string, limit = 50) =>
  useQuery({
    queryKey: qk.showtimes.admin({ page, search, limit }),
    queryFn: () => adminShowtimesAPI.getPage(page, search ? { search } : {}, limit),
    placeholderData: keepPreviousData, // keep the table while the next page loads
  });

export const useAdminTheaters = () => useQuery({ queryKey: qk.theaters.list({ admin: true }), queryFn: () => adminTheatersAPI.getAll() });

/** Movies and theaters for the showtime form's selects. */
export const useShowtimeFormOptions = (enabled = true) =>
  useQuery({
    queryKey: qk.admin.formOptions,
    queryFn: async () => {
      const [movies, theaters] = await Promise.all([adminShowtimesAPI.getMoviesForSelection(), adminShowtimesAPI.getTheatersForSelection()]);
      return { movies, theaters };
    },
    enabled,
  });

export const useCatalogStatus = () => useQuery({ queryKey: qk.admin.catalog, queryFn: adminCatalogAPI.getStatus });

export const useAdminSettings = () => useQuery({ queryKey: qk.admin.settings, queryFn: adminSettingsAPI.getAll });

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
