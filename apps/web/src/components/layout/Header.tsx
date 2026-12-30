"use client";

import { Moon, Pencil, ShoppingCart, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { type ComponentType, useEffect, useRef, useState } from "react";

import { BrandLogo } from "@/components/layout/BrandLogo";
import type { HeaderUserMenuProps } from "@/components/layout/HeaderUserMenu";
import { MobileMenu } from "@/components/layout/MobileMenu";
import {
  getActiveHref,
  getInitials,
  NAV_ITEMS,
} from "@/components/layout/navigation";
import { useSlidingIndicator } from "@/components/motion/MotionPrimitives";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCartCore } from "@/contexts/CartContext";
import { getAvatarUrl } from "@/lib/avatar";
import { canBookEquipment, isAdminRole } from "@/lib/roles";
import { runThemeToggleTransition } from "@/lib/themeTransition";
import { cn } from "@/lib/utils";

let cachedUserMenu: ComponentType<HeaderUserMenuProps> | null = null;
let userMenuPromise: Promise<ComponentType<HeaderUserMenuProps>> | null = null;

function loadUserMenu(): Promise<ComponentType<HeaderUserMenuProps>> {
  if (cachedUserMenu) return Promise.resolve(cachedUserMenu);
  if (!userMenuPromise) {
    userMenuPromise = import("@/components/layout/HeaderUserMenu")
      .then((mod) => {
        cachedUserMenu = mod.HeaderUserMenu;
        return mod.HeaderUserMenu;
      })
      .catch((error) => {
        userMenuPromise = null;
        throw error;
      });
  }
  return userMenuPromise;
}

function preloadUserMenu() {
  void loadUserMenu().catch(() => undefined);
}

export function Header() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const currentTheme = resolvedTheme ?? "dark";
  const { user, isAuth, logout, isLoading } = useAuth();
  const { getTotalItems, editingBookingId, draftConflict } = useCartCore();
  const [UserMenu, setUserMenu] =
    useState<ComponentType<HeaderUserMenuProps> | null>(null);
  const [menuOpenOnMount, setMenuOpenOnMount] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const authActiveRef = useRef(Boolean(isAuth && user));
  authActiveRef.current = Boolean(isAuth && user);

  const activeNavHref = getActiveHref(
    pathname ?? "",
    NAV_ITEMS.map((item) => item.href),
  );
  const { style: navIndicatorStyle, visible: navIndicatorVisible } =
    useSlidingIndicator(navRef, activeNavHref);

  useEffect(() => {
    if (!isAuth || !user) {
      setUserMenu(null);
      setMenuOpenOnMount(false);
    }
  }, [isAuth, user]);

  function openUserMenu() {
    if (cachedUserMenu) {
      setMenuOpenOnMount(true);
      setUserMenu(() => cachedUserMenu);
      return;
    }
    void loadUserMenu()
      .then((component) => {
        if (!authActiveRef.current) return;
        setMenuOpenOnMount(true);
        setUserMenu(() => component);
      })
      .catch(() => undefined);
  }
  const isAdmin = isAdminRole(user?.role);
  const canOpenCart = !isLoading && canBookEquipment(user?.role);
  const totalCartItems = canOpenCart ? getTotalItems() : 0;
  const isEditingBooking = canOpenCart && editingBookingId !== null;
  const hasDraftConflict = canOpenCart && Boolean(draftConflict);
  const cartAriaLabel = isEditingBooking
    ? `Редактирование бронирования #${editingBookingId}${totalCartItems > 0 ? `, позиций: ${totalCartItems}` : ""}${hasDraftConflict ? ", есть конфликт черновика" : ""}`
    : totalCartItems > 0
      ? `Перейти к корзине, позиций: ${totalCartItems}${hasDraftConflict ? ", есть конфликт черновика" : ""}`
      : hasDraftConflict
        ? "Перейти к корзине, есть конфликт черновика"
        : "Перейти к корзине";
  const personalDashboardHref = "/dashboard/bookings/my";
  const personalDashboardLabel = "Мои бронирования";

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/90 backdrop-blur-md supports-backdrop-filter:bg-background/75">
      <div className="container flex h-14 items-center justify-between mx-auto px-4 md:px-8">
        <div className="flex items-center gap-2 lg:gap-6">
          <MobileMenu />
          <Link href="/" className="flex items-center space-x-2">
            <BrandLogo />
            <span className="font-bold inline-block text-foreground">
              GUtv booker
            </span>
          </Link>

          <nav
            ref={navRef}
            aria-label="Основная навигация"
            className="relative hidden lg:flex items-center gap-1"
          >
            <span
              aria-hidden="true"
              style={navIndicatorStyle}
              className="pointer-events-none absolute top-0 left-0 rounded-lg bg-secondary transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
            {NAV_ITEMS.map((item) => {
              const isActive = activeNavHref === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-active={isActive ? "true" : undefined}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative z-10 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors duration-200",
                    isActive
                      ? cn(
                          "text-foreground",
                          !navIndicatorVisible && "bg-secondary",
                        )
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50",
                  )}
                >
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {canOpenCart &&
            (isEditingBooking ? (
              <Button
                variant="outline"
                size="sm"
                asChild
                className={cn(
                  "relative h-9 gap-1.5 px-2.5 border-primary/40 bg-primary/10 text-primary-text hover:bg-primary/15 hover:text-primary-text",
                  hasDraftConflict &&
                    "border-amber-500/60 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200",
                )}
                title={cartAriaLabel}
              >
                <Link href="/cart" aria-label={cartAriaLabel}>
                  <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden text-xs font-semibold sm:inline">
                    Ред. #{editingBookingId}
                  </span>
                  <span className="text-xs font-semibold sm:hidden">
                    #{editingBookingId}
                  </span>
                  {totalCartItems > 0 && (
                    <span
                      key={totalCartItems}
                      className="design-count-pop inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold leading-none text-primary-foreground tabular-nums"
                    >
                      {totalCartItems > 99 ? "99+" : totalCartItems}
                    </span>
                  )}
                  {hasDraftConflict && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-500 ring-2 ring-background"
                    />
                  )}
                </Link>
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="relative hover:bg-secondary/50"
                title={cartAriaLabel}
              >
                <Link href="/cart" aria-label={cartAriaLabel}>
                  <ShoppingCart
                    className="h-[1.1rem] w-[1.1rem]"
                    aria-hidden="true"
                  />
                  {totalCartItems > 0 && (
                    <span
                      key={totalCartItems}
                      className="design-count-pop pointer-events-none absolute -top-0.5 -right-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground tabular-nums shadow-xs"
                    >
                      {totalCartItems > 99 ? "99+" : totalCartItems}
                    </span>
                  )}
                  {hasDraftConflict && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute size-2.5 rounded-full bg-amber-500 ring-2 ring-background",
                        totalCartItems > 0
                          ? "-bottom-0.5 -right-0.5"
                          : "top-1 right-1",
                      )}
                    />
                  )}
                </Link>
              </Button>
            ))}

          <Button
            variant="ghost"
            size="icon"
            onClick={(event) => {
              const next = currentTheme === "dark" ? "light" : "dark";
              runThemeToggleTransition({
                next,
                setTheme,
                triggerEl: event.currentTarget,
              });
            }}
            className="relative hover:bg-secondary/50"
            aria-label="Переключить тему"
          >
            <Sun className="h-[1.1rem] w-[1.1rem] rotate-0 scale-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute h-[1.1rem] w-[1.1rem] rotate-90 scale-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:rotate-0 dark:scale-100" />
          </Button>

          {isLoading ? (
            <output
              aria-live="polite"
              className="ml-2 flex h-9 w-9 items-center justify-center"
            >
              <span
                className="block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent"
                aria-hidden="true"
              />
              <span className="sr-only">Загрузка профиля</span>
            </output>
          ) : isAuth && user ? (
            <div className="flex items-center gap-2 ml-2">
              {UserMenu ? (
                <UserMenu
                  user={user}
                  isAdmin={isAdmin}
                  personalDashboardHref={personalDashboardHref}
                  personalDashboardLabel={personalDashboardLabel}
                  onLogout={logout}
                  defaultOpen={menuOpenOnMount}
                />
              ) : (
                <Button
                  variant="ghost"
                  className="relative h-9 w-9 rounded-full group hidden lg:flex hover:bg-secondary/50"
                  aria-label="Открыть меню пользователя"
                  onPointerEnter={preloadUserMenu}
                  onFocus={preloadUserMenu}
                  onClick={openUserMenu}
                >
                  <Avatar
                    userRole={user.role}
                    className="h-9 w-9 relative border-2 border-background"
                  >
                    <AvatarImage
                      src={getAvatarUrl(
                        user.login,
                        user.role,
                        user.avatarSeed,
                        user.avatarUrl,
                      )}
                      alt={user.login}
                    />
                    <AvatarFallback
                      className={cn(
                        "text-sm font-bold",
                        isAdmin && "bg-primary text-primary-foreground",
                      )}
                    >
                      {getInitials(user.login)}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 ml-1 sm:ml-2">
              <Button
                variant="ghost"
                size="sm"
                asChild
                className="hover:bg-secondary/50 sm:h-9 sm:px-4"
              >
                <Link href="/login">Войти</Link>
              </Button>
              <Button asChild className="hidden sm:inline-flex">
                <Link href="/register">Регистрация</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
