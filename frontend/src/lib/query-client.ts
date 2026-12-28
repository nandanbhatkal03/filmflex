import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';

/** HTTP status of a failed request, if it got an answer. */
export const statusOf = (error: unknown) => (axios.isAxiosError(error) ? error.response?.status : undefined);

/**
 * One cache for the whole app. Data is considered fresh for 30 s; the server's
 * Socket.IO events (see LiveQuerySync) mark it stale sooner when something changes.
 * 4xx answers are not retried: asking again gives the same answer.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) => {
        const status = statusOf(error);
        if (status && status >= 400 && status < 500) return false;
        return failures < 2;
      },
    },
    mutations: { retry: false },
  },
});
