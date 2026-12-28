import { useCallback, useEffect, useRef, useState } from 'react';
import type { Page } from '@/utils/api';

/**
 * A list loaded one page at a time ("Load more").
 *
 * - `key` describes the filters: when it changes, the list starts again at page 1.
 * - `tick` / `isLiveUpdate` come from useLiveRefresh: a live update reloads the pages
 *   already shown, quietly (no loading state), so new or edited rows appear in place.
 *
 * The fetcher is read from a ref, so callers may pass an inline function.
 */
export function usePagedList<T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  key: string,
  live: { tick?: number; isLiveUpdate?: () => boolean } = {},
) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fetchRef = useRef(fetchPage);
  const pagesShown = useRef(1);
  const lastKey = useRef(key);
  const { tick = 0, isLiveUpdate } = live;

  useEffect(() => {
    fetchRef.current = fetchPage;
  });

  useEffect(() => {
    const filtersChanged = lastKey.current !== key;
    lastKey.current = key;
    if (filtersChanged) pagesShown.current = 1;
    const quiet = !filtersChanged && (isLiveUpdate?.() ?? false);
    let cancelled = false;
    if (!quiet) setLoading(true);
    Promise.all(Array.from({ length: pagesShown.current }, (_, i) => fetchRef.current(i + 1)))
      .then((pages) => {
        if (cancelled) return;
        setItems(pages.flatMap((p) => p.items));
        setTotal(pages[pages.length - 1].total);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled && !quiet) setError(err); // a failed quiet refresh keeps the list shown
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [key, tick, isLiveUpdate]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const next = await fetchRef.current(pagesShown.current + 1);
      pagesShown.current += 1;
      setItems((prev) => [...prev, ...next.items]);
      setTotal(next.total);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  }, []);

  /** Reloads the pages shown (after a create, edit or delete). */
  const reload = useCallback(async () => {
    const pages = await Promise.all(Array.from({ length: pagesShown.current }, (_, i) => fetchRef.current(i + 1)));
    setItems(pages.flatMap((p) => p.items));
    setTotal(pages[pages.length - 1].total);
  }, []);

  return { items, setItems, total, hasMore: items.length < total, loading, loadingMore, error, loadMore, reload };
}
