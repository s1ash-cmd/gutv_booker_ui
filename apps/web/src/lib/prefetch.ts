import { bookingApi } from "./bookingApi";
import { queryCache } from "./queryCache";
import { userApi } from "./userApi";

export const BOOKING_DETAIL_TTL_MS = 15_000;
export const BOOKING_LIST_TTL_MS = 15_000;
export const USER_DETAIL_TTL_MS = 20_000;
export const USER_LIST_TTL_MS = 20_000;

export function bookingDetailCacheKey(id: number) {
  return `booking:detail:${id}`;
}

export function userDetailCacheKey(id: number) {
  return `users:detail:${id}`;
}

export function prefetchBookingDetail(id: number) {
  if (!Number.isInteger(id) || id <= 0) return;
  const key = bookingDetailCacheKey(id);
  if (queryCache.peek(key)?.fresh) return;
  void queryCache
    .getOrFetch(key, () => bookingApi.get_by_id(id), {
      ttlMs: BOOKING_DETAIL_TTL_MS,
    })
    .catch(() => undefined);
}

export function prefetchUserDetail(id: number) {
  if (!Number.isInteger(id) || id <= 0) return;
  const key = userDetailCacheKey(id);
  if (queryCache.peek(key)?.fresh) return;
  void queryCache
    .getOrFetch(key, () => userApi.get_by_id(id), {
      ttlMs: USER_DETAIL_TTL_MS,
    })
    .catch(() => undefined);
}

export function scheduleIdleTask(task: () => void, delayMs = 400): () => void {
  if (typeof window === "undefined") return () => undefined;
  const idleWindow = window as Window & {
    requestIdleCallback?: (
      cb: IdleRequestCallback,
      options?: IdleRequestOptions,
    ) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  if (typeof idleWindow.requestIdleCallback === "function") {
    const id = idleWindow.requestIdleCallback(task, { timeout: 1500 });
    return () => idleWindow.cancelIdleCallback?.(id);
  }
  const timer = globalThis.setTimeout(task, delayMs);
  return () => globalThis.clearTimeout(timer);
}
