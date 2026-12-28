import { useEffect } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { subscribeLive, type LiveTopic } from '@/utils/socket';
import { useAdmin } from '@/contexts/AdminContext';
import { qk } from '@/hooks/query-keys';

/** Which cached queries each server event makes stale. */
const STALE_ON: Record<LiveTopic, QueryKey[]> = {
  movie: [qk.movies.all, qk.home, qk.showtimes.all, qk.theaters.all, qk.admin.all],
  theater: [qk.theaters.all, qk.showtimes.all, qk.admin.all],
  showtime: [qk.showtimes.all, qk.theaters.all, qk.home, qk.admin.all],
  promo: [qk.home],
  availability: [qk.showtimes.all, qk.theaters.all],
  stats: [qk.admin.all],
};
const TOPICS = Object.keys(STALE_ON) as LiveTopic[];

/**
 * Turns the server's Socket.IO events into query invalidations, once for the whole
 * app: pages just use their queries and stay current. Bursts of events (a whole
 * schedule generated, several bookings) are collapsed into one refresh per topic.
 * After a reconnect everything is refreshed, since events may have been missed.
 * It resubscribes when the admin logs in or out, so the socket joins or leaves the
 * admin room.
 */
export default function LiveQuerySync({ delayMs = 800 }: { delayMs?: number }) {
  const queryClient = useQueryClient();
  const { adminUser } = useAdmin();
  const adminId = adminUser?.id ?? null;

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const unsubscribe = subscribeLive(TOPICS, (topic) => {
      clearTimeout(timers.get(topic));
      timers.set(
        topic,
        setTimeout(() => {
          if (topic === 'reconnect') {
            queryClient.invalidateQueries();
            return;
          }
          for (const queryKey of STALE_ON[topic]) queryClient.invalidateQueries({ queryKey });
        }, delayMs),
      );
    });
    return () => {
      timers.forEach(clearTimeout);
      unsubscribe();
    };
  }, [queryClient, delayMs, adminId]);

  return null;
}
