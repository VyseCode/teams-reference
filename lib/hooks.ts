"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useLiveQuery<T>(loader: () => Promise<T>, deps: unknown[], intervalMs = 15000) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelled = useRef(false);
  const backoff = useRef(intervalMs);
  const loaderRef = useRef(loader);
  useEffect(() => { loaderRef.current = loader; });

  const run = useCallback(async (silent: boolean) => {
    if (!silent) setLoading(true);
    try {
      const result = await loaderRef.current();
      if (cancelled.current) return;
      setData(result); setError(null); backoff.current = intervalMs;
    } catch (e) {
      if (cancelled.current) return;
      setError(e instanceof Error ? e.message : "Failed to load");
      backoff.current = Math.min(backoff.current * 2, 120000);
    } finally {
      if (!cancelled.current) setLoading(false);
    }
  }, [intervalMs]);

  useEffect(() => {
    cancelled.current = false;
    const t0 = setTimeout(() => { void run(false); }, 0);
    const schedule = () => {
      timer.current = setTimeout(async () => {
        await run(true);
        if (!cancelled.current) schedule();
      }, backoff.current);
    };
    schedule();
    return () => { cancelled.current = true; clearTimeout(t0); if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const refresh = useCallback(() => { void run(false); }, [run]);
  return { data, loading, error, refresh, setData };
}

export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
