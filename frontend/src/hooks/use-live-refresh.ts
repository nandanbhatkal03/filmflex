import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeLive, type LiveTopic } from '@/utils/socket';

/**
 * Re-runs a page's data loading when the server reports a change.
 *
 * Add `tick` to the dependencies of the effect that fetches the data. Inside that
 * effect, `isLiveUpdate()` is true when the run was caused by a live update, so the
 * page can refresh quietly instead of flashing its loading state.
 *
 *   const { tick, isLiveUpdate } = useLiveRefresh(['movie']);
 *   useEffect(() => {
 *     const quiet = isLiveUpdate();
 *     if (!quiet) setLoading(true);
 *     ...
 *   }, [filters, tick]);
 *
 * Bursts of events (a whole schedule being generated, several bookings) are
 * collapsed into one refresh.
 */
export function useLiveRefresh(topics: LiveTopic[], delayMs = 800) {
  const [tick, setTick] = useState(0);
  const seen = useRef(0);
  const key = topics.join(',');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeLive(key.split(',') as LiveTopic[], () => {
      clearTimeout(timer);
      timer = setTimeout(() => setTick((t) => t + 1), delayMs);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [key, delayMs]);

  const isLiveUpdate = useCallback(() => {
    const live = seen.current !== tick;
    seen.current = tick;
    return live;
  }, [tick]);

  return { tick, isLiveUpdate };
}
