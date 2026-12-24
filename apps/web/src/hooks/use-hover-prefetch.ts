"use client";

import { useCallback, useEffect, useRef } from "react";

export function useHoverPrefetch(prefetch: () => void, delayMs = 80) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cancel, [cancel]);

  return {
    onPointerEnter: () => {
      cancel();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        prefetch();
      }, delayMs);
    },
    onPointerLeave: cancel,
    onFocus: () => {
      cancel();
      prefetch();
    },
    onTouchStart: () => {
      cancel();
      prefetch();
    },
  };
}
