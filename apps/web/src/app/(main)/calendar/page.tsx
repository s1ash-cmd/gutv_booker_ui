"use client";

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ru } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { BookingCalendarItemDto } from "@/app/models/booking/booking";
import { CalendarBookingCard } from "@/components/calendar/CalendarBookingCard";
import { ErrorMessage } from "@/components/ErrorMessage";
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { bookingApi } from "@/lib/bookingApi";
import { bookingForms, pluralize } from "@/lib/bookingPresentation";
import { formatStudioDayTime, studioDayBoundsMs } from "@/lib/dateFormat";
import { scheduleIdleTask } from "@/lib/prefetch";
import { queryCache } from "@/lib/queryCache";
import { cn } from "@/lib/utils";

const CALENDAR_CACHE_TTL_MS = 20_000;

function computeMonthCalendarRange(year: number, monthIndex: number) {
  const anchor = new Date(year, monthIndex, 1);
  const monthStart = startOfMonth(anchor);
  const monthEnd = endOfMonth(anchor);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const intervalDays = eachDayOfInterval({
    start: calendarStart,
    end: calendarEnd,
  });
  const bounds = intervalDays.map((day) => {
    const { startMs, endMs } = studioDayBoundsMs(day);
    return {
      day,
      iso: day.toISOString(),
      dayNumber: format(day, "d"),
      inMonth: isSameMonth(day, anchor),
      startMs,
      endMs,
    };
  });
  return {
    days: intervalDays,
    dayBounds: bounds,
    calendarStartIso: new Date(bounds[0].startMs).toISOString(),
    calendarEndIso: new Date(bounds[bounds.length - 1].endMs).toISOString(),
  };
}

type IndexedCalendarBooking = {
  booking: BookingCalendarItemDto;
  startMs: number;
  endMs: number;
  searchText: string;
  period: string;
};

function formatBookingPeriod(booking: BookingCalendarItemDto) {
  return `${formatStudioDayTime(booking.startTime)} — ${formatStudioDayTime(booking.endTime)} МСК`;
}

export default function CalendarPage() {
  const router = useRouter();
  const { isAuth, isLoading } = useAuth();
  const [month, setMonth] = useState(() => new Date());
  const [monthDirection, setMonthDirection] = useState<"next" | "prev" | null>(
    null,
  );
  const [bookings, setBookings] = useState<BookingCalendarItemDto[]>([]);
  const [selectedDay, setSelectedDay] = useState(() => new Date());
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const monthYear = month.getFullYear();
  const monthIndex = month.getMonth();

  const { days, dayBounds, calendarStartIso, calendarEndIso } = useMemo(
    () => computeMonthCalendarRange(monthYear, monthIndex),
    [monthYear, monthIndex],
  );

  function prefetchMonth(offset: number) {
    if (!isAuth) return;
    const target = addMonths(new Date(monthYear, monthIndex, 1), offset);
    const { calendarStartIso: start, calendarEndIso: end } =
      computeMonthCalendarRange(target.getFullYear(), target.getMonth());
    const key = `calendar:${start}:${end}`;
    if (queryCache.peek(key)?.fresh) return;
    void queryCache
      .getOrFetch(key, () => bookingApi.get_calendar(start, end), {
        ttlMs: CALENDAR_CACHE_TTL_MS,
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    if (!isLoading && !isAuth) {
      router.push("/login?next=%2Fcalendar");
    }
  }, [isAuth, isLoading, router]);

  useEffect(() => {
    if (!isAuth) {
      return;
    }

    let cancelled = false;
    const cacheKey = `calendar:${calendarStartIso}:${calendarEndIso}`;
    const force = reloadKey > 0;
    const cached = !force
      ? queryCache.peek<BookingCalendarItemDto[]>(cacheKey)
      : null;

    if (cached) {
      setBookings(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    if (cached?.fresh) {
      return () => {
        cancelled = true;
      };
    }

    async function loadBookings() {
      try {
        const data = await queryCache.getOrFetch(
          cacheKey,
          () => bookingApi.get_calendar(calendarStartIso, calendarEndIso),
          { ttlMs: CALENDAR_CACHE_TTL_MS, force },
        );
        if (!cancelled) setBookings(data);
      } catch (err: unknown) {
        if (cancelled) return;
        if (!cached) {
          setError(
            err instanceof Error
              ? err.message
              : "Не удалось загрузить календарь",
          );
          setBookings([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadBookings();
    return () => {
      cancelled = true;
    };
  }, [isAuth, calendarStartIso, calendarEndIso, reloadKey]);

  // Idle-prefetch next month once current month is ready so clicking ">" is instant.
  useEffect(() => {
    if (!isAuth || loading || error) return;
    return scheduleIdleTask(() => {
      const target = addMonths(new Date(monthYear, monthIndex, 1), 1);
      const { calendarStartIso: start, calendarEndIso: end } =
        computeMonthCalendarRange(target.getFullYear(), target.getMonth());
      const key = `calendar:${start}:${end}`;
      if (queryCache.peek(key)?.fresh) return;
      void queryCache
        .getOrFetch(key, () => bookingApi.get_calendar(start, end), {
          ttlMs: CALENDAR_CACHE_TTL_MS,
        })
        .catch(() => undefined);
    });
  }, [isAuth, loading, error, monthYear, monthIndex]);

  const indexedBookings = useMemo<IndexedCalendarBooking[]>(() => {
    return bookings.map((booking) => {
      const equipment = booking.equipment
        .map((item) => `${item.modelName} ${item.inventoryNumber}`)
        .join(" ");
      return {
        booking,
        startMs: Date.parse(booking.startTime),
        endMs: Date.parse(booking.endTime),
        searchText: [
          booking.userName,
          booking.telegramUsername,
          booking.reason,
          equipment,
        ]
          .join(" ")
          .toLowerCase(),
        period: formatBookingPeriod(booking),
      };
    });
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const normalized = deferredQuery.trim().toLowerCase();
    if (!normalized) return indexedBookings;
    return indexedBookings.filter((entry) =>
      entry.searchText.includes(normalized),
    );
  }, [indexedBookings, deferredQuery]);

  const bookingsByDay = useMemo(() => {
    return dayBounds.map(({ startMs, endMs }) => {
      const matches: IndexedCalendarBooking[] = [];
      for (const entry of filteredBookings) {
        if (entry.startMs < endMs && entry.endMs > startMs) {
          matches.push(entry);
        }
      }
      return matches;
    });
  }, [dayBounds, filteredBookings]);

  const selectedBookings = useMemo(() => {
    const idx = days.findIndex((day) => isSameDay(day, selectedDay));
    if (idx !== -1) return bookingsByDay[idx];
    const { startMs, endMs } = studioDayBoundsMs(selectedDay);
    return filteredBookings.filter(
      (entry) => entry.startMs < endMs && entry.endMs > startMs,
    );
  }, [days, selectedDay, bookingsByDay, filteredBookings]);

  function changeMonth(offset: number) {
    setMonthDirection(offset >= 0 ? "next" : "prev");
    const nextMonth = addMonths(month, offset);
    setMonth(nextMonth);
    setSelectedDay(nextMonth);
  }

  const slideClass =
    monthDirection === "next"
      ? "design-slide-next"
      : monthDirection === "prev"
        ? "design-slide-prev"
        : undefined;

  if (!isAuth) {
    return (
      <main className="bg-background px-4 pt-4 pb-6 md:pt-5">
        <div className="mx-auto max-w-6xl py-12 text-center text-muted-foreground">
          Загрузка...
        </div>
      </main>
    );
  }

  return (
    <main className="bg-background px-4 pt-4 pb-6 md:pt-5">
      <div className="mx-auto max-w-6xl space-y-4 md:space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="design-headline-reveal text-2xl font-bold md:text-3xl">
              Календарь бронирований
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Выберите день, чтобы увидеть активные и завершённые бронирования.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onPointerEnter={() => prefetchMonth(-1)}
              onFocus={() => prefetchMonth(-1)}
              onClick={() => changeMonth(-1)}
              aria-label="Предыдущий месяц"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div
              key={`${monthYear}-${monthIndex}`}
              className={cn(
                "min-w-40 text-center text-sm font-semibold capitalize",
                slideClass,
              )}
            >
              {format(month, "LLLL yyyy", { locale: ru })}
            </div>
            <Button
              variant="outline"
              size="icon"
              onPointerEnter={() => prefetchMonth(1)}
              onFocus={() => prefetchMonth(1)}
              onClick={() => changeMonth(1)}
              aria-label="Следующий месяц"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по человеку, технике или причине"
            className="pl-9"
          />
        </div>

        {error && (
          <ErrorMessage
            message={error}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center text-xs font-medium text-muted-foreground">
              {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => (
                <div key={day} className="py-2">
                  {day}
                </div>
              ))}
            </div>

            <div
              key={`${monthYear}-${monthIndex}`}
              className={cn("grid grid-cols-7", slideClass)}
            >
              {dayBounds.map((cell, index) => {
                const dayBookings = bookingsByDay[index];
                const isSelected = isSameDay(cell.day, selectedDay);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(cell.day)}
                    className={cn(
                      "min-h-16 cursor-pointer border-b border-r border-border p-1 text-left transition-[background-color,box-shadow] duration-150 motion-reduce:transition-none hover:bg-secondary/50 sm:min-h-28 sm:p-2",
                      !cell.inMonth && "bg-muted/20 text-muted-foreground",
                      isSelected &&
                        "bg-primary/10 ring-1 ring-inset ring-primary",
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between gap-0.5 sm:mb-2">
                      <span className="text-xs font-semibold sm:text-sm">
                        {cell.dayNumber}
                      </span>
                      {dayBookings.length > 0 && (
                        <span className="min-w-5 rounded-full bg-primary/15 px-1 py-0.5 text-center text-[10px] font-semibold text-primary sm:px-2 sm:text-[11px]">
                          {dayBookings.length}
                        </span>
                      )}
                    </div>

                    <div className="hidden space-y-1 sm:block">
                      {dayBookings.slice(0, 3).map(({ booking }) => (
                        <div
                          key={booking.id}
                          className="truncate rounded-md bg-secondary px-2 py-1 text-[11px] font-medium"
                        >
                          {booking.status === "Completed" && "✓ "}
                          {booking.userName}:{" "}
                          {booking.equipment[0]?.modelName ?? booking.reason}
                        </div>
                      ))}
                      {dayBookings.length > 3 && (
                        <div className="text-[11px] text-muted-foreground">
                          + еще {dayBookings.length - 3}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="rounded-xl border border-border bg-card p-4">
            <div className="mb-4 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <div>
                <h2 className="font-semibold">
                  {format(selectedDay, "d MMMM yyyy", { locale: ru })}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {pluralize(selectedBookings.length, bookingForms)}
                </p>
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                Загружаем...
              </div>
            ) : selectedBookings.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                На этот день ничего не забронировано.
              </div>
            ) : (
              <div key={selectedDay.toDateString()} className="space-y-3">
                {selectedBookings.map(({ booking, period }, index) => (
                  <div
                    key={booking.id}
                    className="design-stagger-item"
                    style={staggerStyle(index)}
                  >
                    <CalendarBookingCard booking={booking} period={period} />
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
