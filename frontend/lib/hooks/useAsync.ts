"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Small data hook shared by every dashboard section: it keeps `loading`
 * honest on refetch and drops results from a request the component has
 * already moved past.
 */
export function useAsync<T>(fetcher: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const latest = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fetcher, deps);

  useEffect(() => {
    const ticket = ++latest.current;
    let cancelled = false;
    setLoading(true);
    run()
      .then((result) => {
        if (cancelled || ticket !== latest.current) return;
        setData(result);
        setError(null);
      })
      .catch((e: unknown) => {
        if (cancelled || ticket !== latest.current) return;
        setError(e instanceof Error ? e.message : "Yuklab bo'lmadi");
      })
      .finally(() => {
        if (!cancelled && ticket === latest.current) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [run, nonce]);

  return { data, loading, error, reload: () => setNonce((n) => n + 1) };
}
