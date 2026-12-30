"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useRef } from "react";
import { Header } from "@/components/layout/Header";
import {
  ADMIN_NAV_ITEMS,
  ADMIN_OVERVIEW_ITEM,
  getActiveHref,
  MY_BOOKINGS_ITEM,
  PROFILE_NAV_ITEM,
} from "@/components/layout/navigation";
import { useSlidingIndicator } from "@/components/motion/MotionPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { isAdminRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

export function LayoutWrapper({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const subNavRef = useRef<HTMLDivElement>(null);
  const showSidebar = pathname?.startsWith("/dashboard");
  const isAdmin = isAdminRole(user?.role);
  const menuItems = isAdmin
    ? [
        ADMIN_OVERVIEW_ITEM,
        MY_BOOKINGS_ITEM,
        ...ADMIN_NAV_ITEMS,
        PROFILE_NAV_ITEM,
      ]
    : [MY_BOOKINGS_ITEM, PROFILE_NAV_ITEM];
  const activeHref = getActiveHref(
    pathname,
    menuItems.map((item) => item.href),
  );
  const indicatorKey =
    showSidebar && user ? `${activeHref ?? ""}:${isAdmin ? "a" : "u"}` : null;
  const { style: indicatorStyle, visible: indicatorVisible } =
    useSlidingIndicator(subNavRef, indicatorKey);

  if (!showSidebar) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-svh w-full min-w-0 flex-col">
      <div className="sticky top-0 z-40 w-full min-w-0">
        <Header />
        {user && (
          <nav
            aria-label="Личный кабинет"
            className="border-b border-border/50 bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80"
          >
            <div className="container mx-auto overflow-x-auto px-4 py-2 md:px-8">
              <div
                ref={subNavRef}
                className="relative flex w-max flex-nowrap gap-1 lg:w-full lg:flex-wrap"
              >
                <span
                  aria-hidden="true"
                  style={indicatorStyle}
                  className="pointer-events-none absolute top-0 left-0 rounded-lg bg-secondary transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                />
                {menuItems.map((item) => {
                  const isActive = activeHref === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      data-active={isActive ? "true" : undefined}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative z-10 inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200 lg:py-2",
                        isActive
                          ? cn(
                              "text-foreground",
                              !indicatorVisible && "bg-secondary",
                            )
                          : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {item.name}
                    </Link>
                  );
                })}
              </div>
            </div>
          </nav>
        )}
      </div>
      <div className="flex w-full min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
