/** Adds a `from` query parameter so the target page can link back here. */
export function withFrom(href: string, from: string) {
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}from=${encodeURIComponent(from)}`;
}

/** Returns a same-site path from the `from` query parameter, or null. */
export function readFrom(value: string | null): string | null {
  if (!value || !/^\/(?!\/|\\)/.test(value)) return null;
  return value;
}

export function backLabelFor(path: string) {
  if (path.startsWith("/dashboard/bookings/")) return "Назад к бронированию";
  return "Назад";
}

/**
 * Returns to the referring page through history so the referrer's own back
 * button keeps working; falls back to a push when the page was opened fresh.
 */
export function goBack(
  router: { back: () => void; push: (href: string) => void },
  from: string | null,
  fallback: string,
) {
  if (from && window.history.length > 1) router.back();
  else router.push(from ?? fallback);
}

/**
 * Navigates back in history when opened from another page on this site,
 * or pushes the fallback route when opened directly (e.g. from a Telegram link).
 */
export function goBackOrFallback(
  router: { back: () => void; push: (href: string) => void },
  fallback: string,
) {
  if (typeof window !== "undefined" && window.history.length > 1) {
    if (document.referrer) {
      try {
        if (new URL(document.referrer).origin !== window.location.origin) {
          router.push(fallback);
          return;
        }
      } catch {
        router.push(fallback);
        return;
      }
    }
    router.back();
  } else {
    router.push(fallback);
  }
}
