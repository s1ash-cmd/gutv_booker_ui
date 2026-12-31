"use client";

import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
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
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useHoverPrefetch } from "@/hooks/use-hover-prefetch";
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
import { bookingApi } from "@/lib/bookingApi";
import {
  bookingForms,
  formatBookingPeriod,
  pluralize,
  unitForms,
} from "@/lib/bookingPresentation";
import { formatStudioDayTime } from "@/lib/dateFormat";
import { prefetchBookingDetail } from "@/lib/prefetch";
import { invalidateBookingCaches } from "@/lib/queryCache";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const OLD_OVERDUE_THRESHOLD_DAYS = 7;

function UserAvatar({
  name,
  login,
  role,
  avatarSeed,
  avatarUrl,
}: {
  name: string;
  login: string;
  role: string;
  avatarSeed: string | null;
  avatarUrl: string | null;
}) {
  return (
    <Avatar userRole={role} className="size-8 shrink-0">
      <AvatarImage
        src={getAvatarUrl(login, role, avatarSeed, avatarUrl)}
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
  index,
  onComplete,
  completing,
  actionsDisabled,
}: {
  booking: AdminDashboardBooking;
  meta: string;
  accent?: "overdue" | "pending" | "schedule";
  index?: number;
  onComplete?: () => void;
  completing?: boolean;
  actionsDisabled?: boolean;
}) {
  const prefetchHandlers = useHoverPrefetch(() =>
    prefetchBookingDetail(booking.id),
  );
  return (
    <li
      style={index !== undefined ? staggerStyle(index) : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-200 focus-within:bg-secondary/60 hover:bg-secondary/60",
        index !== undefined && "design-stagger-item",
        accent === "overdue" &&
          "bg-destructive/5 focus-within:bg-destructive/10 hover:bg-destructive/10",
      )}
    >
      <UserAvatar
        name={booking.userName}
        login={booking.login}
        role={booking.userRole}
        avatarSeed={booking.userAvatarSeed}
        avatarUrl={booking.userAvatarUrl}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link
            href={`/dashboard/bookings/${booking.id}`}
            prefetch={false}
            {...prefetchHandlers}
            className="block truncate text-sm font-medium outline-none after:absolute after:inset-0 after:content-['']"
          >
            {booking.reason}
          </Link>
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
      {onComplete ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={actionsDisabled}
          onClick={onComplete}
          className="relative z-10 shrink-0"
        >
          <Check className="mr-1 size-3.5" />
          {completing ? "Завершаю…" : "Завершить"}
        </Button>
      ) : (
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-foreground"
        />
      )}
    </li>
  );
}

function DashboardSummaryContent() {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkCompleting, setBulkCompleting] = useState(false);
  const requestIdRef = useRef(0);

  const loadSummary = useCallback(async (isRefresh = false) => {
    const id = ++requestIdRef.current;
    const cached = !isRefresh ? adminDashboardApi.peekSummary() : null;
    if (cached) {
      setSummary(cached.data);
      setLoading(false);
      if (cached.fresh) {
        setRefreshing(false);
        return;
      }
      setRefreshing(true);
    } else if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await adminDashboardApi.getSummary({ force: isRefresh });
      if (id === requestIdRef.current) {
        setSummary(data);
      }
    } catch (err: unknown) {
      if (id === requestIdRef.current && !cached) {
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

  async function handleCompleteBooking(booking: AdminDashboardBooking) {
    setCompletingId(booking.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await bookingApi.complete(booking.id, booking.revision);
      invalidateBookingCaches();
      setActionNotice(`Бронирование #${booking.id} отмечено завершённым.`);
      await loadSummary(true);
    } catch (err: unknown) {
      setActionError(
        getErrorMessage(
          err,
          `Не удалось завершить бронирование #${booking.id}`,
        ),
      );
    } finally {
      setCompletingId(null);
    }
  }

  async function handleBulkCompleteOldOverdue() {
    if (!summary) return;
    setBulkCompleting(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const cutoff = new Date(
        Date.parse(summary.generatedAt) -
          OLD_OVERDUE_THRESHOLD_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString();
      const count = await adminDashboardApi.completeOverdueBefore(cutoff);
      setBulkDialogOpen(false);
      setActionNotice(
        count > 0
          ? `Закрыто старых просроченных: ${pluralize(count, bookingForms)}.`
          : "Старых просроченных бронирований не осталось.",
      );
      await loadSummary(true);
    } catch (err: unknown) {
      setActionError(
        getErrorMessage(err, "Не удалось закрыть старые бронирования"),
      );
    } finally {
      setBulkCompleting(false);
    }
  }

  const openFeedbackTotal = summary
    ? summary.newFeedbackCount + summary.inProgressFeedbackCount
    : 0;
  const anyActionBusy = completingId !== null || bulkCompleting;

  return (
    <div className="p-4 pb-6 md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card/60 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="design-headline-reveal text-2xl font-bold tracking-tight md:text-3xl">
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
              disabled={loading || refreshing || anyActionBusy}
              onClick={() => void loadSummary(true)}
            >
              <RefreshCw
                className={cn("mr-1.5 size-4", refreshing && "animate-spin")}
              />
              Обновить
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/presets">
                <Layers className="mr-1.5 size-4" />
                Комплекты
              </Link>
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

        {actionError && <ErrorMessage message={actionError} />}

        {actionNotice && (
          <output className="design-stagger-item flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {actionNotice}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setActionNotice(null)}
            >
              Скрыть
            </Button>
          </output>
        )}

        {loading && !summary ? (
          <DashboardSkeleton />
        ) : (
          summary && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Link
                  href="/dashboard/bookings?status=Pending"
                  style={staggerStyle(0)}
                  className={cn(
                    "design-stagger-item group rounded-2xl border bg-card/60 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm",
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
                    <ArrowRight className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/dashboard/bookings?status=Approved"
                  style={staggerStyle(1)}
                  className={cn(
                    "design-stagger-item group rounded-2xl border bg-card/60 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm",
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
                      ? summary.oldOverdueBookingsCount > 0
                        ? `Из них ${summary.oldOverdueBookingsCount} старше 7 дней`
                        : "Требуется возврат техники"
                      : "Просроченных возвратов нет"}
                    <ArrowRight className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/calendar/new"
                  style={staggerStyle(2)}
                  className="design-stagger-item group rounded-2xl border border-border bg-card/60 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm"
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
                    <ArrowRight className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href={
                    summary.newFeedbackCount > 0
                      ? "/dashboard/feedback?status=NEW"
                      : "/dashboard/feedback"
                  }
                  style={staggerStyle(3)}
                  className={cn(
                    "design-stagger-item group rounded-2xl border bg-card/60 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm",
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
                    <ArrowRight className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
                  </p>
                </Link>
              </div>

              {summary.overdueBookings.length > 0 && (
                <section
                  style={staggerStyle(4)}
                  className="design-stagger-item rounded-2xl border border-destructive/40 bg-card/60 p-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-5 text-destructive" />
                      <h2 className="font-semibold">Просроченные возвраты</h2>
                      <Badge variant="destructive">
                        {summary.overdueBookingsCount}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {summary.oldOverdueBookingsCount > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={anyActionBusy}
                          onClick={() => setBulkDialogOpen(true)}
                        >
                          <Archive className="mr-1.5 size-3.5" />
                          Закрыть старше {OLD_OVERDUE_THRESHOLD_DAYS} дн. (
                          {summary.oldOverdueBookingsCount})
                        </Button>
                      )}
                      <Button asChild size="sm" variant="ghost">
                        <Link href="/dashboard/bookings?status=Approved">
                          Все активные
                          <ArrowRight className="ml-1 size-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                  <ul className="space-y-1.5">
                    {summary.overdueBookings.map((booking, index) => (
                      <BookingRow
                        key={booking.id}
                        booking={booking}
                        index={index}
                        accent="overdue"
                        meta={`${formatOverdueDuration(booking.endTime, summary.generatedAt)} · возврат до ${formatStudioDayTime(booking.endTime)} МСК`}
                        onComplete={() => void handleCompleteBooking(booking)}
                        completing={completingId === booking.id}
                        actionsDisabled={anyActionBusy}
                      />
                    ))}
                  </ul>
                </section>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <section
                  style={staggerStyle(5)}
                  className="design-stagger-item flex flex-col rounded-2xl border border-border bg-card/60 p-5"
                >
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
                      {summary.pendingBookings.map((booking, index) => (
                        <BookingRow
                          key={booking.id}
                          booking={booking}
                          index={index}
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

                <section
                  style={staggerStyle(6)}
                  className="design-stagger-item flex flex-col rounded-2xl border border-border bg-card/60 p-5"
                >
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
                      {summary.todaySchedule.map((booking, index) => {
                        const moment = describeTodayScheduleItem(
                          booking.startTime,
                          booking.endTime,
                          summary.generatedAt,
                        );
                        return (
                          <BookingRow
                            key={booking.id}
                            booking={booking}
                            index={index}
                            accent="schedule"
                            meta={`${moment.label} МСК`}
                          />
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              <section
                style={staggerStyle(7)}
                className="design-stagger-item rounded-2xl border border-border bg-card/60 p-5"
              >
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
                    {summary.openFeedback.map((item, index) => (
                      <li
                        key={item.id}
                        style={staggerStyle(index)}
                        className="design-stagger-item"
                      >
                        <Link
                          href={`/dashboard/feedback?id=${item.id}`}
                          prefetch={false}
                          className="group flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 transition-colors duration-200 hover:bg-secondary/50"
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
                            className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-foreground"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div
                  style={staggerStyle(8)}
                  className="design-stagger-item flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm"
                >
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

                <div
                  style={staggerStyle(9)}
                  className="design-stagger-item flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm"
                >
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

                <div
                  style={staggerStyle(10)}
                  className="design-stagger-item flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm"
                >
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

                <div
                  style={staggerStyle(11)}
                  className="design-stagger-item flex flex-col justify-between rounded-2xl border border-border bg-card/50 p-5 transition-[background-color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-card hover:shadow-sm"
                >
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

              <Dialog
                open={bulkDialogOpen}
                onOpenChange={(open) => {
                  if (!bulkCompleting) setBulkDialogOpen(open);
                }}
              >
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>
                      Закрыть старые просроченные бронирования?
                    </DialogTitle>
                    <DialogDescription>
                      В статус «Завершено» перейдут{" "}
                      {pluralize(summary.oldOverdueBookingsCount, bookingForms)}
                      , срок возврата которых истёк более{" "}
                      {OLD_OVERDUE_THRESHOLD_DAYS} дней назад. Уведомления
                      пользователям в Telegram отправляться не будут, изменения
                      сохранятся в истории броней.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={bulkCompleting}
                      onClick={() => setBulkDialogOpen(false)}
                    >
                      Отмена
                    </Button>
                    <Button
                      type="button"
                      disabled={bulkCompleting}
                      onClick={() => void handleBulkCompleteOldOverdue()}
                    >
                      {bulkCompleting
                        ? "Закрываю…"
                        : `Завершить (${summary.oldOverdueBookingsCount})`}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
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
