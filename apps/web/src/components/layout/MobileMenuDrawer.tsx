"use client";

import { LogOut, SquareTerminal, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandLogo } from "@/components/layout/BrandLogo";
import {
  ADMIN_NAV_ITEMS,
  FEEDBACK_NAV_ITEM,
  getActiveHref,
  getInitials,
  MY_BOOKINGS_ITEM,
  NAV_ITEMS,
} from "@/components/layout/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { getAvatarUrl } from "@/lib/avatar";
import { isAdminRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

const PROFILE_HREF = "/dashboard/profile";
const ADMIN_HREF = "/dashboard";

const linkClassName =
  "relative flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-200";
const inactiveLinkClassName =
  "text-muted-foreground hover:text-foreground hover:bg-secondary/50";
const activeLinkClassName = "bg-muted text-foreground font-medium";

export function MobileMenuDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const { user, isAuth, logout } = useAuth();

  const signedInUser = isAuth ? user : null;
  const isAdmin = isAdminRole(signedInUser?.role);
  const navItems = signedInUser
    ? [...NAV_ITEMS, FEEDBACK_NAV_ITEM, MY_BOOKINGS_ITEM]
    : [...NAV_ITEMS, FEEDBACK_NAV_ITEM];
  const activeHref = getActiveHref(pathname, [
    ...navItems.map((item) => item.href),
    ...(signedInUser ? [PROFILE_HREF] : []),
    ...(isAdmin
      ? [ADMIN_HREF, ...ADMIN_NAV_ITEMS.map((item) => item.href)]
      : []),
  ]);

  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="w-[280px] sm:w-[320px] border-r border-border/50 bg-background/95 backdrop-blur-md p-0 dark:bg-card/95 data-[state=open]:duration-300 data-[state=closed]:duration-200 [&>button]:hidden"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Навигационное меню</SheetTitle>
          <SheetDescription>
            {signedInUser
              ? "Мобильное меню навигации и действий пользователя."
              : "Мобильное меню навигации, входа и регистрации."}
          </SheetDescription>
        </SheetHeader>
        <div className="h-full flex flex-col bg-transparent">
          <div className="px-4 py-4 border-b border-border/30">
            <div className="relative flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-muted/70 px-3 py-2.5 dark:bg-card/70">
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo className="h-9 w-9 shrink-0" />
                <h2 className="text-base font-bold text-foreground">Меню</h2>
              </div>
              <SheetClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label="Закрыть меню"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </SheetClose>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="px-3 py-4">
              <p className="px-3 text-xs text-muted-foreground tracking-wider mb-2">
                НАВИГАЦИЯ
              </p>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const isActive = activeHref === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        linkClassName,
                        isActive ? activeLinkClassName : inactiveLinkClassName,
                      )}
                    >
                      <item.icon
                        className={cn(
                          "w-4 h-4 ml-2 transition-colors shrink-0",
                          isActive ? "text-primary-text" : "",
                        )}
                      />
                      <span className="text-sm">{item.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            {isAdmin && (
              <div className="px-3 pb-4">
                <p className="px-3 text-xs text-muted-foreground tracking-wider mb-2">
                  УПРАВЛЕНИЕ
                </p>
                <nav className="space-y-1">
                  <Link
                    href={`${ADMIN_HREF}/`}
                    onClick={close}
                    aria-current={
                      activeHref === ADMIN_HREF ? "page" : undefined
                    }
                    className={cn(
                      linkClassName,
                      "text-primary-text hover:bg-primary/10",
                      activeHref === ADMIN_HREF && "bg-primary/10",
                    )}
                  >
                    <SquareTerminal className="w-4 h-4 ml-2 shrink-0" />
                    <span className="text-sm font-semibold">
                      Панель управления
                    </span>
                  </Link>
                  {ADMIN_NAV_ITEMS.map((item) => {
                    const isActive = activeHref === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={close}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          linkClassName,
                          isActive
                            ? activeLinkClassName
                            : inactiveLinkClassName,
                        )}
                      >
                        <item.icon
                          className={cn(
                            "w-4 h-4 ml-2 transition-colors shrink-0",
                            isActive ? "text-primary-text" : "",
                          )}
                        />
                        <span className="text-sm">{item.name}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>
            )}
          </div>

          {signedInUser ? (
            <div className="p-3 border-t border-border/30 bg-transparent space-y-3">
              <Link
                href={PROFILE_HREF}
                onClick={close}
                aria-current={activeHref === PROFILE_HREF ? "page" : undefined}
                className="relative block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <div
                  className={cn(
                    "relative flex items-center gap-3 px-3 py-3 bg-muted/70 border border-border/50 rounded-xl transition-colors hover:bg-muted/90 dark:bg-card/70 dark:hover:bg-card/90",
                    activeHref === PROFILE_HREF &&
                      "border-primary/60 bg-muted dark:bg-card/90",
                  )}
                >
                  <div className="relative shrink-0">
                    <Avatar
                      userRole={signedInUser.role}
                      className="h-10 w-10 relative border-2 border-background"
                    >
                      <AvatarImage
                        src={getAvatarUrl(
                          signedInUser.login,
                          signedInUser.role,
                          signedInUser.avatarSeed,
                          signedInUser.avatarUrl,
                        )}
                        alt={signedInUser.login}
                      />
                      <AvatarFallback
                        className={cn(
                          "text-sm font-bold",
                          isAdmin && "bg-primary text-primary-foreground",
                        )}
                      >
                        {getInitials(signedInUser.login)}
                      </AvatarFallback>
                    </Avatar>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {signedInUser.name}
                      </p>
                      {isAdmin && (
                        <span className="inline-flex items-center gap-1 bg-primary/10 text-primary-text text-[10px] font-bold px-1.5 py-0.5 rounded border border-primary/20 shrink-0">
                          <span className="w-1 h-1 bg-primary-text rounded-full animate-pulse" />
                          Админ
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {signedInUser.login}
                    </p>
                  </div>
                </div>
              </Link>

              <Separator className="bg-border/50" />

              <Button
                variant="ghost"
                className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => {
                  logout();
                  close();
                }}
              >
                <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center shrink-0">
                  <LogOut className="h-4 w-4" />
                </div>
                <span className="text-sm">Выйти</span>
              </Button>
            </div>
          ) : (
            <div className="p-3 border-t border-border/30 bg-transparent space-y-2">
              <Button
                asChild
                variant="outline"
                onClick={close}
                className="w-full"
              >
                <Link href="/login">Войти</Link>
              </Button>
              <Button asChild onClick={close} className="w-full">
                <Link href="/register">Регистрация</Link>
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
