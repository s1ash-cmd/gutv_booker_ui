"use client";

import { ArrowDown, ArrowUp, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  UserListGroup,
  UserPage,
  UserResponseDto,
} from "@/app/models/user/user";
import { AdminOnly } from "@/components/AdminOnly";
import { BookingPagination } from "@/components/BookingPagination";
import { ErrorMessage } from "@/components/ErrorMessage";
import {
  staggerStyle,
  useSlidingIndicator,
} from "@/components/motion/MotionPrimitives";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { useHoverPrefetch } from "@/hooks/use-hover-prefetch";
import { getAvatarUrl } from "@/lib/avatar";
import { prefetchUserDetail, USER_LIST_TTL_MS } from "@/lib/prefetch";
import { invalidateUserCaches, queryCache } from "@/lib/queryCache";
import { getRoleLabel, hasRoninAccess } from "@/lib/roles";
import { userApi } from "@/lib/userApi";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

type Tab = "all" | "admins" | "osnova" | "users" | "banned";

const tabs: { id: Tab; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "admins", label: "Админы" },
  { id: "osnova", label: "Основа" },
  { id: "users", label: "Малыши" },
  { id: "banned", label: "Бан" },
];

const tabGroups: Record<Tab, UserListGroup> = {
  all: "All",
  admins: "Admins",
  osnova: "Osnova",
  users: "Users",
  banned: "Banned",
};

const emptyPage: UserPage = {
  items: [],
  totalCount: 0,
  page: 1,
  pageSize: 50,
  counts: { all: 0, admins: 0, osnova: 0, users: 0, banned: 0 },
};

const peoplePluralRules = new Intl.PluralRules("ru");
const peopleForms: Record<string, string> = {
  one: "человек",
  few: "человека",
  many: "человек",
  other: "человека",
};

function UserAvatar({ user }: { user: UserResponseDto }) {
  return (
    <Avatar userRole={user.role} className="size-8">
      <AvatarImage
        src={getAvatarUrl(
          user.login,
          user.role,
          user.avatarSeed,
          user.avatarUrl,
        )}
        alt=""
      />
      <AvatarFallback className="text-xs">
        {user.name.substring(0, 1).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

function StatusLabel() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-destructive">
      <span className="size-1.5 rounded-full bg-destructive" />
      Забанен
    </span>
  );
}

const columns =
  "md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1fr)_3.5rem_minmax(0,1fr)_1rem] md:gap-x-4";

function UserListRow({
  user,
  isSelf,
  roninBusy,
  index,
  onToggleRonin,
}: {
  user: UserResponseDto;
  isSelf: boolean;
  roninBusy: boolean;
  index: number;
  onToggleRonin: (user: UserResponseDto) => void;
}) {
  const prefetchHandlers = useHoverPrefetch(() => prefetchUserDetail(user.id));

  return (
    <li
      style={staggerStyle(index)}
      className={cn(
        "design-stagger-item group relative flex min-h-14 items-center gap-3 px-4 py-2 transition-colors duration-200 focus-within:bg-secondary/50 hover:bg-secondary/50",
        columns,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar user={user} />
        <div className="min-w-0">
          <Link
            href={`/dashboard/users/${user.id}`}
            prefetch={false}
            {...prefetchHandlers}
            className="block truncate text-sm outline-none after:absolute after:inset-0 after:content-['']"
          >
            {user.name}
            {isSelf && (
              <span className="ml-1.5 text-xs text-muted-foreground">· вы</span>
            )}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {user.banned ? (
              <span className="text-destructive">
                <span className="md:hidden">Забанен · </span>
                {user.banReason?.trim() || "Без причины"}
              </span>
            ) : (
              <>
                @{user.login}
                <span className="md:hidden"> · {getRoleLabel(user.role)}</span>
              </>
            )}
          </p>
        </div>
      </div>
      <span className="hidden truncate text-sm text-muted-foreground md:block">
        {user.telegramUsername ? `@${user.telegramUsername}` : "—"}
      </span>
      <span className="hidden truncate text-sm text-muted-foreground md:block">
        {getRoleLabel(user.role)}
      </span>
      <div className="relative z-10 flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground md:justify-center">
        <span aria-hidden="true" className="md:hidden">
          Ronin
        </span>
        <Switch
          checked={hasRoninAccess(user.role)}
          disabled={isSelf || user.role === "Admin" || roninBusy}
          onCheckedChange={() => onToggleRonin(user)}
          aria-label={
            user.role === "Admin"
              ? `${user.name}: у администратора доступ к Ronin есть всегда`
              : `Доступ к Ronin для ${user.name}`
          }
        />
      </div>
      <span className="hidden md:block">{user.banned && <StatusLabel />}</span>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-foreground"
      />
    </li>
  );
}

export default function UsersPage() {
  return (
    <AdminOnly>
      <UsersList />
    </AdminOnly>
  );
}

function UsersList() {
  const { user: me } = useAuth();
  const [result, setResult] = useState<UserPage>(emptyPage);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [roninBusyId, setRoninBusyId] = useState<number | null>(null);
  const latestRequest = useRef(0);
  const tabsRef = useRef<HTMLDivElement>(null);
  const { style: tabIndicatorStyle, visible: tabIndicatorVisible } =
    useSlidingIndicator(tabsRef, `${tab}:${result.counts.all}`);

  // The server searches and pages; typing waits for a pause before asking it.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchQuery.trim();
      if (next === search) return;
      setSearch(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, search]);

  const loadUsers = useCallback(
    async (force = false) => {
      const requestId = ++latestRequest.current;
      const group = tabGroups[tab];
      const descending = sortOrder === "desc";
      const cacheKey = `users:page:${page}:${group}:${descending}:${search}`;
      const cached = !force ? queryCache.peek<UserPage>(cacheKey) : null;
      if (cached) {
        setResult(cached.data);
        setLoading(false);
        setError(null);
        if (cached.fresh) return;
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const data = await queryCache.getOrFetch(
          cacheKey,
          () =>
            userApi.get_page({
              page,
              search,
              group,
              descending,
            }),
          { ttlMs: USER_LIST_TTL_MS, force },
        );
        if (requestId === latestRequest.current) setResult(data);
      } catch (err: unknown) {
        if (requestId !== latestRequest.current) return;
        console.error("Ошибка загрузки пользователей:", err);
        if (!cached) {
          setError(
            getErrorMessage(
              err,
              "Не удалось загрузить пользователей. Попробуйте позже.",
            ),
          );
          setResult((current) => ({ ...current, items: [], totalCount: 0 }));
        }
      } finally {
        if (requestId === latestRequest.current) setLoading(false);
      }
    },
    [page, search, tab, sortOrder],
  );

  useEffect(() => {
    void loadUsers(false);
    return () => {
      latestRequest.current++;
    };
  }, [loadUsers]);

  async function toggleRonin(user: UserResponseDto) {
    if (roninBusyId !== null) return;
    setRoninBusyId(user.id);
    setError(null);
    try {
      if (hasRoninAccess(user.role)) await userApi.make_user(user.id);
      else await userApi.grant_ronin(user.id);
      invalidateUserCaches();
      // The person may move to another tab, and the tab counts change with them.
      await loadUsers(true);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Не удалось изменить доступ к Ronin"));
    } finally {
      setRoninBusyId(null);
    }
  }

  const counts = result.counts;
  const visibleUsers = result.items;
  const isSearching = loading || searchQuery.trim() !== search;

  const SortIcon = sortOrder === "asc" ? ArrowUp : ArrowDown;

  return (
    <div className="bg-background px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4">
          <h1 className="design-headline-reveal text-xl font-bold sm:text-2xl">
            Пользователи
          </h1>
          {!loading && (
            <p className="text-sm text-muted-foreground">
              {counts.all} {peopleForms[peoplePluralRules.select(counts.all)]}
            </p>
          )}
        </div>

        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              placeholder="Поиск по имени, логину, Telegram"
              aria-label="Поиск пользователей"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="bg-card pl-9"
            />
          </div>
          <div className="shrink-0 overflow-x-auto rounded-lg border border-border bg-card p-[3px]">
            <div
              ref={tabsRef}
              role="tablist"
              aria-label="Фильтр по роли"
              className="relative inline-flex min-w-full gap-0.5 sm:min-w-0"
            >
              <span
                aria-hidden="true"
                style={tabIndicatorStyle}
                className="pointer-events-none absolute top-0 left-0 rounded-md bg-secondary transition-[transform,width,height,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
              {tabs.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-active={active}
                    onClick={() => {
                      setTab(item.id);
                      setPage(1);
                    }}
                    className={cn(
                      "relative z-10 shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-sm whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-primary",
                      active
                        ? cn(
                            "text-foreground",
                            !tabIndicatorVisible && "bg-secondary",
                          )
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span className="ml-1 opacity-60">{counts[item.id]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <ErrorMessage
            message={error}
            onRetry={() => void loadUsers(true)}
            className="mb-4"
          />
        )}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div
            className={cn(
              "hidden min-h-9 items-center border-b border-border px-4 text-xs text-muted-foreground",
              columns,
            )}
          >
            <button
              type="button"
              onClick={() => {
                setSortOrder((current) => (current === "asc" ? "desc" : "asc"));
                setPage(1);
              }}
              className="inline-flex cursor-pointer items-center gap-1 justify-self-start transition-colors duration-200 hover:text-foreground"
              aria-label={
                sortOrder === "asc"
                  ? "Сортировать имена в обратном порядке"
                  : "Сортировать имена в алфавитном порядке"
              }
            >
              Пользователь <SortIcon className="size-3" />
            </button>
            <span>Telegram</span>
            <span>Роль</span>
            <span className="text-center">Ronin</span>
            <span>Статус</span>
            <span />
          </div>

          {isSearching ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Загрузка пользователей…
            </p>
          ) : visibleUsers.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {searchQuery || tab !== "all"
                ? "Никого не нашлось"
                : "Пользователей пока нет"}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleUsers.map((user, index) => (
                <UserListRow
                  key={user.id}
                  user={user}
                  index={index}
                  isSelf={me?.id === String(user.id)}
                  roninBusy={roninBusyId === user.id}
                  onToggleRonin={(target) => void toggleRonin(target)}
                />
              ))}
            </ul>
          )}
        </div>

        {!isSearching && result.totalCount > result.pageSize && (
          <div className="mt-4">
            <BookingPagination
              page={result.page}
              pageSize={result.pageSize}
              totalCount={result.totalCount}
              loading={loading}
              label="Страницы пользователей"
              onPageChange={(next) => {
                setPage(next);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
