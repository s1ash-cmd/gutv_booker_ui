"use client";

import { usePathname } from "next/navigation";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useState,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Animated route wrapper that triggers a crisp entrance when navigating between pages.
 */
export function PageTransition({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();

  return (
    <div
      key={pathname}
      data-page-stage=""
      className={cn("design-page-enter flex flex-1 flex-col", className)}
    >
      {children}
    </div>
  );
}

/**
 * Measures the active child (`[data-active="true"]`) inside a container and
 * returns transform + dimension styles for a smooth sliding pill/indicator.
 */
export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string | number | null | undefined,
  orientation: "horizontal" | "vertical" = "horizontal",
) {
  const [rect, setRect] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    visible: boolean;
  }>({ x: 0, y: 0, width: 0, height: 0, visible: false });

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      '[data-active="true"]',
    );
    if (!activeEl) {
      setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const x = activeEl.offsetLeft;
    const y = activeEl.offsetTop;
    const width = activeEl.offsetWidth;
    const height = activeEl.offsetHeight;
    setRect((prev) =>
      prev.visible &&
      prev.x === x &&
      prev.y === y &&
      prev.width === width &&
      prev.height === height
        ? prev
        : { x, y, width, height, visible: width > 0 && height > 0 },
    );
  }, [containerRef]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever activeKey changes.
  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(container);
    const activeEl = container.querySelector<HTMLElement>(
      '[data-active="true"]',
    );
    if (activeEl) observer.observe(activeEl);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeKey, containerRef, measure]);

  const style: CSSProperties =
    orientation === "vertical"
      ? {
          transform: `translate3d(0, ${rect.y}px, 0)`,
          height: `${rect.height}px`,
          opacity: rect.visible ? 1 : 0,
        }
      : {
          transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          opacity: rect.visible ? 1 : 0,
        };

  return { style, visible: rect.visible };
}

/**
 * Generates CSS custom property for staggered card / list reveal animations
 * without React timer overhead. Caps stagger index so large lists stay brisk.
 */
export function staggerStyle(index: number, cap = 12): CSSProperties {
  return {
    "--stagger-i": Math.min(Math.max(index, 0), cap),
  } as CSSProperties;
}
