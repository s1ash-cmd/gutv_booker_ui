"use client";

import { LogOut, Package, SquareTerminal } from "lucide-react";
import Link from "next/link";
import { getInitials } from "@/components/layout/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getAvatarUrl } from "@/lib/avatar";
import { cn } from "@/lib/utils";

export type HeaderUser = {
  login: string;
  name: string;
  role: string;
  avatarSeed: string | null;
  avatarUrl?: string | null;
};

export type HeaderUserMenuProps = {
  user: HeaderUser;
  isAdmin: boolean;
  personalDashboardHref: string;
  personalDashboardLabel: string;
  onLogout: () => Promise<void>;
  defaultOpen?: boolean;
};

export function HeaderUserMenu({
  user,
  isAdmin,
  personalDashboardHref,
  personalDashboardLabel,
  onLogout,
  defaultOpen = false,
}: HeaderUserMenuProps) {
  return (
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-9 w-9 rounded-full group hidden lg:flex hover:bg-secondary/50 transition-[background-color,transform] duration-200"
          aria-label="Открыть меню пользователя"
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
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end">
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link
            href="/dashboard/profile"
            className="flex flex-col items-start space-y-1 py-2"
          >
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium leading-none">{user.name}</p>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary-text text-[10px] font-bold px-1.5 py-0.5 rounded border border-primary/20">
                  <span className="w-1 h-1 bg-primary-text rounded-full animate-pulse" />
                  Админ
                </span>
              )}
            </div>
            <p className="text-xs leading-none text-muted-foreground">
              {user.login}
            </p>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />

        {isAdmin && (
          <>
            <DropdownMenuItem asChild>
              <Link
                href="/dashboard/"
                className="cursor-pointer text-primary-text focus:text-primary-text focus:bg-primary/10"
              >
                <SquareTerminal className="mr-2 h-4 w-4" />
                <span className="font-semibold">Панель управления</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}

        <DropdownMenuItem asChild>
          <Link href={personalDashboardHref} className="cursor-pointer">
            <Package className="mr-2 h-4 w-4" />
            <span>{personalDashboardLabel}</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive cursor-pointer"
          onClick={onLogout}
        >
          <LogOut className="mr-2 h-4 w-4" />
          <span>Выйти</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
