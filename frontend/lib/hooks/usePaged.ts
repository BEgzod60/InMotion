"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface Paged<T> {
  items: T[];
  loading: boolean;
  loadingMore: boolean;
  /** True while the last page came back full, i.e. there may be more. */
  hasMore: boolean;
  error: string | null;
  loadMore: () => void;
  reload: () => void;
}

/**
 * Loads a list one page at a time. The admin API caps every list at 200 rows
 * and the pages used to read only the first one, so anything past it was
 * simply invisible. `fetchPage(offset)` returns that page's rows.
 */
export function usePaged<T>(
  fetchPage: (offset: number) => Promise<T[]>,
  pageSize: number,
  deps: unknown[] = [],
): Paged<T> {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const ticket = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fetcher = useCallback(fetchPage, deps);

  useEffect(() => {
    const mine = ++ticket.current;
    setLoading(true);
    setError(null);
    fetcher(0)
      .then((rows) => {
        if (mine !== ticket.current) return;
        setItems(rows);
        setHasMore(rows.length >= pageSize);
      })
      .catch((e: unknown) => {
        if (mine !== ticket.current) return;
        setError(e instanceof Error ? e.message : "Yuklab bo'lmadi");
      })
      .finally(() => {
        if (mine === ticket.current) setLoading(false);
      });
  }, [fetcher, pageSize, nonce]);

  const loadMore = useCallback(() => {
    const mine = ticket.current;
    setLoadingMore(true);
    fetcher(items.length)
      .then((rows) => {
        if (mine !== ticket.current) return;
        setItems((current) => [...current, ...rows]);
        setHasMore(rows.length >= pageSize);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Yuklab bo'lmadi"))
      .finally(() => setLoadingMore(false));
  }, [fetcher, items.length, pageSize]);

  return { items, loading, loadingMore, hasMore, error, loadMore, reload: () => setNonce((n) => n + 1) };
}
