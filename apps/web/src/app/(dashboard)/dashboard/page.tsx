"use client";

import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  MessageSquare,
  Package,
  RefreshCw,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminOnly } from "@/components/AdminOnly";
import { ErrorMessage } from "@/components/ErrorMessage";
import {
  FeedbackStatusBadge,
  feedbackKindNames,
  formatFeedbackDate,
} from "@/components/feedback/FeedbackDetails";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type AdminDashboardBooking,
  type AdminDashboardSummary,
  adminDashboardApi,
} from "@/lib/adminDashboardApi";
import {
  describeTodayScheduleItem,
  formatDashboardHeaderDate,
  formatOverdueDuration,
} from "@/lib/adminDashboardPresentation";
import { getAvatarUrl } from "@/lib/avatar";
import {
  formatBookingPeriod,
  pluralize,
  unitForms,
} from "@/lib/bookingPresentation";
import { formatStudioDayTime } from "@/lib/dateFormat";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

function UserAvatar({
  name,
  login,
  avatarSeed,
  avatarUrl,
}: {
  name: string;
  login: string;
  avatarSeed: string | null;
  avatarUrl: string | null;
}) {
  return (
    <Avatar className="size-8 shrink-0">
      <AvatarImage
        src={getAvatarUrl(avatarSeed || login, avatarUrl ?? undefined)}
        alt=""
      />
      <AvatarFallback className="text-xs">
        {name.substring(0, 1).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <div
            key={key}
            className="rounded-2xl border border-border bg-card/60 p-5"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-3 h-8 w-16" />
            <Skeleton className="mt-2 h-3.5 w-36" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[1, 2].map((key) => (
          <div
            key={key}
            className="rounded-2xl border border-border bg-card/60 p-5"
          >
            <Skeleton className="h-5 w-44" />
            <div className="mt-4 space-y-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BookingRow({
  booking,
  meta,
  accent,
}: {
  booking: AdminDashboardBooking;
  meta: string;
  accent?: "overdue" | "pending" | "schedule";
}) {
  return (
    <li>
      <Link
        href={`/dashboard/bookings/${booking.id}`}
        className={cn(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-primary",
          accent === "overdue" && "bg-destructive/5 hover:bg-destructive/10",
        )}
      >
        <UserAvatar
          name={booking.userName}
          login={booking.login}
          avatarSeed={booking.userAvatarSeed}
          avatarUrl={booking.userAvatarUrl}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">
              {booking.reason}
            </span>
            {booking.hasWarnings && (
              <AlertTriangle
                aria-label="Есть предупреждения"
                className="size-3.5 shrink-0 text-orange-600 dark:text-orange-400"
              />
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {booking.userName} · {pluralize(booking.equipmentCount, unitForms)}
          </p>
          <p
            className={cn(
              "mt-0.5 truncate text-xs",
              accent === "overdue"
                ? "font-medium text-destructive"
                : "text-muted-foreground",
            )}
          >
            {meta}
          </p>
        </div>
        <span className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:inline">
          #{booking.id}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
}

function DashboardSummaryContent() {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadSummary = useCallback(async (isRefresh = false) => {
    const id = ++requestIdRef.current;
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await adminDashboardApi.getSummary();
      if (id === requestIdRef.current) {
        setSummary(data);
      }
    } catch (err: unknown) {
      if (id === requestIdRef.current) {
        setError(getErrorMessage(err, "Не удалось загрузить сводку панели"));
      }
    } finally {
      if (id === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadSummary(false);
    return () => {
      requestIdRef.current++;
    };
  }, [loadSummary]);

  const openFeedbackTotal = summary
    ? summary.newFeedbackCount + summary.inProgressFeedbackCount
    : 0;

  return (
    <div className="p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card/60 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
              Панель управления
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {summary
                ? formatDashboardHeaderDate(summary.generatedAt)
                : "Загружаем актуальное состояние студии…"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={loading || refreshing}
              onClick={() => void loadSummary(true)}
            >
              <RefreshCw
                className={cn("mr-1.5 size-4", refreshing && "animate-spin")}
              />
              Обновить
            </Button>
            <Button asChild size="sm">
              <Link href="/calendar/new">
                <Calendar className="mr-1.5 size-4" />
                Таймлайн
              </Link>
            </Button>
          </div>
        </div>

        {error && (
          <ErrorMessage
            message={error}
            onRetry={() => void loadSummary(Boolean(summary))}
          />
        )}

        {loading && !summary ? (
          <DashboardSkeleton />
        ) : (
          summary && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Link
                  href="/dashboard/bookings?status=Pending"
                  className={cn(
                    "group rounded-2xl border bg-card/60 p-5 transition-colors hover:bg-card",
                    summary.pendingBookingsCount > 0
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "border-border",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Ждут подтверждения
                    </span>
                    <Clock
                      className={cn(
                        "size-4",
                        summary.pendingBookingsCount > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground",
                      )}
                    />
                  </div>
                  <div className="mt-2 text-3xl font-bold tabular-nums">
                    {summary.pendingBookingsCount}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    {summary.pendingBookingsCount > 0
                      ? "Открыть очередь заявок"
                      : "Все заявки разобраны"}
                    <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/dashboard/bookings?status=Approved"
                  className={cn(
                    "group rounded-2xl border bg-card/60 p-5 transition-colors hover:bg-card",
                    summary.overdueBookingsCount > 0
                      ? "border-destructive/50 bg-destructive/5"
                      : "border-border",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Просрочен возврат
                    </span>
                    <AlertTriangle
                      className={cn(
                        "size-4",
                        summary.overdueBookingsCount > 0
                          ? "text-destructive"
                          : "text-muted-foreground",
                      )}
                    />
                  </div>
                  <div
                    className={cn(
                      "mt-2 text-3xl font-bold tabular-nums",
                      summary.overdueBookingsCount > 0 && "text-destructive",
                    )}
                  >
                    {summary.overdueBookingsCount}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    {summary.overdueBookingsCount > 0
                      ? "Требуется возврат техники"
                      : "Просроченных возвратов нет"}
                    <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/calendar/new"
                  className="group rounded-2xl border border-border bg-card/60 p-5 transition-colors hover:bg-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Сегодня по графику
                    </span>
                    <CalendarClock className="size-4 text-primary" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-3xl font-bold tabular-nums">
                      {summary.todayPickupsCount}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      выдач ·
                    </span>
                    <span className="text-3xl font-bold tabular-nums">
                      {summary.todayReturnsCount}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      возвратов
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    На руках сейчас: {summary.activeBookingsCount}
                    <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href={
                    summary.newFeedbackCount > 0
                      ? "/dashboard/feedback?status=NEW"
                      : "/dashboard/feedback"
                  }
                  className={cn(
                    "group rounded-2xl border bg-card/60 p-5 transition-colors hover:bg-card",
                    summary.newFeedbackCount > 0
                      ? "border-primary/40 bg-primary/5"
                      : "border-border",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Открытые обращения
                    </span>
                    <MessageSquare className="size-4 text-primary" />
                  </div>
                  <div className="mt-2 text-3xl font-bold tabular-nums">
                    {openFeedbackTotal}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    {summary.newFeedbackCount} новых ·{" "}
                    {summary.inProgressFeedbackCount} в работе
                    <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>
              </div>

              {summary.overdueBookings.length > 0 && (
                <section className="rounded-2xl border border-destructive/40 bg-card/60 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-5 text-destructive" />
                      <h2 className="font-semibold">Просроченные возвраты</h2>
                      <Badge variant="destructive">
                        {summary.overdueBookingsCount}
                      </Badge>
                    </div>
                    <Button asChild size="sm" variant="ghost">
                      <Link href="/dashboard/bookings?status=Approved">
                        Все активные
                        <ArrowRight className="ml-1 size-3.5" />
                      </Link>
                    </Button>
                  </div>
                  <ul className="space-y-1.5">
                    {summary.overdueBookings.map((booking) => (
                      <BookingRow
                        key={booking.id}
                        booking={booking}
                        accent="overdue"
                        meta={`${formatOverdueDuration(booking.endTime, summary.generatedAt)} · возврат до ${formatStudioDayTime(booking.endTime)} МСК`}
                      />
                    ))}
                  </ul>
                </section>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="flex flex-col rounded-2xl border border-border bg-card/60 p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="size-4 text-amber-600 dark:text-amber-400" />
                      <h2 className="font-semibold">Ожидают подтверждения</h2>
                      {summary.pendingBookingsCount > 0 && (
                        <Badge variant="secondary">
                          {summary.pendingBookingsCount}
                        </Badge>
                      )}
                    </div>
                    <Button asChild size="sm" variant="ghost">
                      <Link href="/dashboard/bookings?status=Pending">
                        Все
                        <ArrowRight className="ml-1 size-3.5" />
                      </Link>
                    </Button>
                  </div>

                  {summary.pendingBookings.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-sm text-muted-foreground">
                      <CheckCircle2 className="mb-2 size-6 text-emerald-600/80 dark:text-emerald-400/80" />
                      Новых заявок на подтверждение нет
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {summary.pendingBookings.map((booking) => (
                        <BookingRow
                          key={booking.id}
                          booking={booking}
                          accent="pending"
                          meta={formatBookingPeriod(
                            booking.startTime,
                            booking.endTime,
                          )}
                        />
                      ))}
                    </ul>
                  )}
                </section>

                <section className="flex flex-col rounded-2xl border border-border bg-card/60 p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="size-4 text-primary" />
                      <h2 className="font-semibold">Сегодня в студии</h2>
                      {summary.todaySchedule.length > 0 && (
                        <Badge variant="secondary">
                          {summary.todaySchedule.length}
                        </Badge>
                      )}
                    </div>
                    <Button asChild size="sm" variant="ghost">
                      <Link href="/calendar/new">
                        Календарь
                        <ArrowRight className="ml-1 size-3.5" />
                      </Link>
                    </Button>
                  </div>

                  {summary.todaySchedule.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-sm text-muted-foreground">
                      На сегодня выдач и возвратов нет
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {summary.todaySchedule.map((booking) => {
                        const moment = describeTodayScheduleItem(
                          booking.startTime,
                          booking.endTime,
                          summary.generatedAt,
                        );
                        return (
                          <BookingRow
                            key={booking.id}
                            booking={booking}
                            accent="schedule"
                            meta={`${moment.label} МСК`}
                          />
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              <section className="rounded-2xl border border-border bg-card/60 p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="size-4 text-primary" />
                    <h2 className="font-semibold">Открытые обращения</h2>
                    {openFeedbackTotal > 0 && (
                      <Badge variant="secondary">{openFeedbackTotal}</Badge>
                    )}
                  </div>
                  <Button asChild size="sm" variant="ghost">
                    <Link href="/dashboard/feedback">
                      Все обращения
                      <ArrowRight className="ml-1 size-3.5" />
                    </Link>
                  </Button>
                </div>

                {summary.openFeedback.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Открытых обращений нет
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {summary.openFeedback.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/dashboard/feedback?id=${item.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 transition-colors hover:bg-secondary/50"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <FeedbackStatusBadge status={item.status} />
                              <span className="text-xs text-muted-foreground">
                                {feedbackKindNames[item.kind]}
                              </span>
                              <span className="truncate text-sm font-medium">
                                {item.subject}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {item.authorName} (@{item.authorLogin}) ·{" "}
                              {formatFeedbackDate(item.createdAt)}
                            </p>
                          </div>
                          <ChevronRight
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5">
                  <div>
                    <Calendar className="mb-3 h-5 w-5 text-primary" />
                    <h2 className="font-semibold">Бронирования</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.pendingBookingsCount} ожидают ·{" "}
                      {summary.activeBookingsCount} на руках
                    </p>
                  </div>
                  <Button asChild className="mt-4 w-full" variant="outline">
                    <Link href="/dashboard/bookings">Открыть бронирования</Link>
                  </Button>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5">
                  <div>
                    <Package className="mb-3 h-5 w-5 text-primary" />
                    <h2 className="font-semibold">Оборудование</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.equipmentModelsCount} моделей ·{" "}
                      {summary.equipmentUnitsCount} ед.
                      {summary.inoperableUnitsCount > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {" "}
                          · {summary.inoperableUnitsCount} неисправно
                        </span>
                      )}
                    </p>
                  </div>
                  <Button asChild className="mt-4 w-full" variant="outline">
                    <Link href="/dashboard/equipment">
                      Открыть оборудование
                    </Link>
                  </Button>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5">
                  <div>
                    <Users className="mb-3 h-5 w-5 text-primary" />
                    <h2 className="font-semibold">Пользователи</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.totalUsersCount} всего
                      {summary.bannedUsersCount > 0 &&
                        ` · ${summary.bannedUsersCount} заблокировано`}
                    </p>
                  </div>
                  <Button asChild className="mt-4 w-full" variant="outline">
                    <Link href="/dashboard/users">Открыть пользователей</Link>
                  </Button>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5">
                  <div>
                    <MessageSquare className="mb-3 h-5 w-5 text-primary" />
                    <h2 className="font-semibold">Обращения</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.newFeedbackCount} новых ·{" "}
                      {summary.inProgressFeedbackCount} в работе
                    </p>
                  </div>
                  <Button asChild className="mt-4 w-full" variant="outline">
                    <Link href="/dashboard/feedback">Открыть обращения</Link>
                  </Button>
                </div>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}

export default function DashboardHome() {
  return (
    <AdminOnly>
      <DashboardSummaryContent />
    </AdminOnly>
  );
}
