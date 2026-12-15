"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// One active list request per mounted screen. A late save refreshes the current filters.
export function useListRequest<T>(url: string, apply: (data: T) => void) {
  const current = useRef({ url, apply });
  const mounted = useRef(false);
  const active = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => { current.current = { url, apply }; });
  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setFailed(false);
    try {
      const response = await fetch(current.current.url, { signal });
      if (response.status === 401 && !signal.aborted) {
        window.location.replace("/login?reason=locked");
        return;
      }
      if (!response.ok) throw new Error("Unable to load list");
      const data: T = await response.json();
      if (!signal.aborted) current.current.apply(data);
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const delay = new URL(url, window.location.origin).searchParams.has("q") ? 180 : 0;
    const timer = window.setTimeout(refresh, delay);
    return () => {
      mounted.current = false;
      window.clearTimeout(timer);
      active.current?.abort();
    };
  }, [url, refresh]);

  return { loading, failed, refresh };
}
