"use client";

type ThemeMode = "light" | "dark";

type ViewTransitionHandle = {
  ready: Promise<void>;
  finished: Promise<void>;
};

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionHandle;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Synchronously updates the root theme class and color-scheme so View Transition
 * snapshots capture the exact final colors in a single frame without waiting for
 * next-themes' asynchronous useEffect.
 */
export function applyThemeDomSync(next: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(next);
  root.style.colorScheme = next;
}

export function freezeCssTransitions(): () => void {
  if (typeof document === "undefined") return () => undefined;
  const style = document.createElement("style");
  style.dataset.themeFreeze = "true";
  style.textContent =
    "*,*::before,*::after{transition:none!important;-webkit-transition:none!important}";
  document.head.appendChild(style);
  void window.getComputedStyle(document.body).opacity;
  return () => {
    window.requestAnimationFrame(() => {
      style.remove();
    });
  };
}

function mountRippleOverrideStyle(): () => void {
  const style = document.createElement("style");
  style.dataset.themeRipple = "true";
  style.textContent =
    "::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}::view-transition-old(root){z-index:1}::view-transition-new(root){z-index:2}";
  document.head.appendChild(style);
  return () => {
    style.remove();
  };
}

/**
 * Switches between light and dark themes with zero header/body desync.
 * When View Transitions API is available and reduced motion is off, reveals the
 * new theme via a smooth GPU-composited circular wave expanding from the button.
 */
export function runThemeToggleTransition({
  next,
  setTheme,
  triggerEl,
}: {
  next: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  triggerEl?: HTMLElement | null;
}) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    setTheme(next);
    return;
  }

  const doc = document as DocumentWithViewTransition;

  if (!doc.startViewTransition || prefersReducedMotion()) {
    const unfreeze = freezeCssTransitions();
    applyThemeDomSync(next);
    setTheme(next);
    unfreeze();
    return;
  }

  const rect = triggerEl?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 48;
  const y = rect ? rect.top + rect.height / 2 : 28;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const root = document.documentElement;
  const cleanupRippleStyle = mountRippleOverrideStyle();

  let unfreeze: (() => void) | null = null;
  const transition = doc.startViewTransition(() => {
    unfreeze = freezeCssTransitions();
    applyThemeDomSync(next);
    setTheme(next);
  });

  void transition.ready
    .then(() => {
      unfreeze?.();
      unfreeze = null;
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 480,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
      unfreeze?.();
      unfreeze = null;
    });

  void transition.finished.finally(() => {
    unfreeze?.();
    cleanupRippleStyle();
  });
}
