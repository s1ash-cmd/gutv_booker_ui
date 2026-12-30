"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useSlidingIndicator } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";

const views = [
  { href: "/calendar", label: "Месяц" },
  { href: "/calendar/new", label: "Таймлайн" },
] as const;

export function CalendarViewSwitch() {
  const pathname = usePathname();
  const trackRef = useRef<HTMLElement>(null);
  const activeHref = views.find((view) => view.href === pathname)?.href ?? null;
  const { style: indicatorStyle, visible: indicatorVisible } =
    useSlidingIndicator(trackRef, activeHref ?? "none");

  return (
    <nav
      ref={trackRef}
      aria-label="Вид календаря"
      className="relative inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1"
    >
      <span
        aria-hidden="true"
        style={indicatorStyle}
        className="pointer-events-none absolute top-0 left-0 rounded-md bg-primary shadow-xs transition-[transform,width,height,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
      />

      {views.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            data-active={active ? "true" : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative z-10 inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
              active
                ? cn(
                    "text-primary-foreground",
                    !indicatorVisible && "bg-primary",
                  )
                : "text-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
