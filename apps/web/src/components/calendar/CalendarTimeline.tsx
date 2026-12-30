"use client";

import { addDays, addWeeks, format, startOfDay, startOfWeek } from "date-fns";
import { ru } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Filter, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { BookingCalendarItemDto } from "@/app/models/booking/booking";
import { CalendarBookingCard } from "@/components/calendar/CalendarBookingCard";
import {
  type CalendarUnit,
  EquipmentWeek,
  formatBookingPeriod,
} from "@/components/calendar/EquipmentWeek";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { bookingApi } from "@/lib/bookingApi";
import { studioDayBoundsMs } from "@/lib/dateFormat";
import { equipmentApi } from "@/lib/equipmentApi";
import { scheduleIdleTask } from "@/lib/prefetch";
import { queryCache } from "@/lib/queryCache";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const CALENDAR_CACHE_TTL_MS = 20_000;
const categoryCollator = new Intl.Collator("ru");
const inventoryCollator = new Intl.Collator("ru", { numeric: true });

function computeWeekRange(weekStartTimestamp: number) {
  const start = new Date(weekStartTimestamp);
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    addDays(start, index),
  );
  const last = weekDays[6];
  return {
    days: weekDays,
    startIso: new Date(studioDayBoundsMs(start).startMs).toISOString(),
    endIso: new Date(studioDayBoundsMs(last).endMs).toISOString(),
    interval:
      start.getMonth() === last.getMonth()
        ? `${format(start, "d")}–${format(last, "d MMMM", { locale: ru })}`
        : `${format(start, "d MMM", { locale: ru })} — ${format(last, "d MMM", { locale: ru })}`,
  };
}

const categories: Record<string, string> = {
  Camera: "Камеры",
  Lens: "Объективы",
  Card: "Карты памяти",
  Battery: "Аккумуляторы",
  Charger: "Зарядные устройства",
  Sound: "Звук",
  Stand: "Штативы и стойки",
  Light: "Свет",
  Filters: "Фильтры и переходники",
  Other: "Прочее",
};

const weekStart = (day: Date) => startOfWeek(day, { weekStartsOn: 1 });

export function CalendarTimeline() {
  const router = useRouter();
  const { isAuth, isLoading } = useAuth();
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [weekSlide, setWeekSlide] = useState<{
    dir: "next" | "prev";
    seq: number;
  } | null>(null);
  const timelineStageRef = useRef<HTMLDivElement>(null);
  const bookingDetails = useRef<HTMLElement>(null);
  const showMobileDetails = useIsMobile();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [onlyBooked, setOnlyBooked] = useState(false);
  const [category, setCategory] = useState("");
  const [bookings, setBookings] = useState<BookingCalendarItemDto[]>([]);
  const [inventory, setInventory] = useState<CalendarUnit[]>([]);
  const [loadedWeek, setLoadedWeek] = useState<string | null>(null);
  const [inventoryReady, setInventoryReady] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [weekLoading, setWeekLoading] = useState(false);
  const [bookingsReloadKey, setBookingsReloadKey] = useState(0);
  const [inventoryReloadKey, setInventoryReloadKey] = useState(0);

  const weekStartMs = weekStart(day).getTime();

  const { days, startIso, endIso, interval } = useMemo(
    () => computeWeekRange(weekStartMs),
    [weekStartMs],
  );

  // Trigger directional week slide animation on the wrapper without unmounting EquipmentWeek
  // so EquipmentWeek keeps its internal scroll position ref across week changes.
  useLayoutEffect(() => {
    const el = timelineStageRef.current;
    if (!el || !weekSlide) return;
    const cls =
      weekSlide.dir === "next" ? "design-slide-next" : "design-slide-prev";
    el.classList.remove("design-slide-next", "design-slide-prev");
    void el.offsetWidth;
    el.classList.add(cls);
  }, [weekSlide]);

  function prefetchWeekForDate(targetDay: Date) {
    if (!isAuth) return;
    const { startIso: start, endIso: end } = computeWeekRange(
      weekStart(targetDay).getTime(),
    );
    const key = `calendar:${start}:${end}`;
    if (queryCache.peek(key)?.fresh) return;
    void queryCache
      .getOrFetch(key, () => bookingApi.get_calendar(start, end), {
        ttlMs: CALENDAR_CACHE_TTL_MS,
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    if (!isLoading && !isAuth) router.replace("/login?next=%2Fcalendar%2Fnew");
  }, [isLoading, isAuth, router]);

  useEffect(() => {
    if (!isAuth) return;
    let active = true;
    const cacheKey = `calendar:${startIso}:${endIso}`;
    const force = bookingsReloadKey > 0;
    const cached = !force
      ? queryCache.peek<BookingCalendarItemDto[]>(cacheKey)
      : null;

    setBookingError(null);
    if (cached) {
      setBookings(cached.data);
      setLoadedWeek(startIso);
      setWeekLoading(false);
    } else {
      setWeekLoading(true);
    }

    if (cached?.fresh) {
      return () => {
        active = false;
      };
    }

    queryCache
      .getOrFetch(cacheKey, () => bookingApi.get_calendar(startIso, endIso), {
        ttlMs: CALENDAR_CACHE_TTL_MS,
        force,
      })
      .then((result) => {
        if (!active) return;
        setBookings(result);
        setLoadedWeek(startIso);
      })
      .catch((error: unknown) => {
        if (active && !cached)
          setBookingError(
            getErrorMessage(error, "Не удалось загрузить календарь"),
          );
      })
      .finally(() => {
        if (active) setWeekLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuth, startIso, endIso, bookingsReloadKey]);

  // Idle-prefetch next week once current week finishes loading.
  useEffect(() => {
    if (!isAuth || weekLoading || bookingError || loadedWeek !== startIso) {
      return;
    }
    return scheduleIdleTask(() => {
      const { startIso: start, endIso: end } = computeWeekRange(
        weekStart(addWeeks(new Date(weekStartMs), 1)).getTime(),
      );
      const key = `calendar:${start}:${end}`;
      if (queryCache.peek(key)?.fresh) return;
      void queryCache
        .getOrFetch(key, () => bookingApi.get_calendar(start, end), {
          ttlMs: CALENDAR_CACHE_TTL_MS,
        })
        .catch(() => undefined);
    });
  }, [isAuth, weekLoading, bookingError, loadedWeek, startIso, weekStartMs]);

  useEffect(() => {
    if (!isAuth) return;
    let active = true;
    const force = inventoryReloadKey > 0;
    const mapToUnits = (
      items: Awaited<ReturnType<typeof equipmentApi.get_all_items>>,
    ): CalendarUnit[] =>
      items.map((item) => ({
        modelName: item.modelName ?? "Оборудование",
        inventoryNumber: item.inventoryNumber,
        category: item.modelCategory ?? "Other",
        operable: item.available,
      }));

    setInventoryError(null);
    const cached = !force ? equipmentApi.peek_all_items() : null;
    if (cached) {
      setInventory(mapToUnits(cached.data));
      setInventoryReady(true);
    }
    if (cached?.fresh) {
      return () => {
        active = false;
      };
    }

    equipmentApi
      .get_all_items({ force })
      .then((items) => {
        if (!active) return;
        setInventory(mapToUnits(items));
        setInventoryReady(true);
      })
      .catch((error: unknown) => {
        if (active && !cached)
          setInventoryError(
            getErrorMessage(error, "Не удалось загрузить оборудование"),
          );
      });
    return () => {
      active = false;
    };
  }, [isAuth, inventoryReloadKey]);

  const indexedBookings = useMemo(
    () =>
      bookings.map((booking) => ({
        booking,
        searchText: [
          booking.userName,
          booking.telegramUsername,
          booking.reason,
          ...booking.equipment.map(
            (item) => `${item.modelName} ${item.inventoryNumber}`,
          ),
        ]
          .join(" ")
          .toLocaleLowerCase("ru"),
      })),
    [bookings],
  );

  const sortedAllUnits = useMemo(() => {
    const units = new Map<string, CalendarUnit>();
    for (const unit of inventory) {
      units.set(unit.inventoryNumber, unit);
    }
    for (const booking of bookings) {
      for (const item of booking.equipment) {
        if (!units.has(item.inventoryNumber)) {
          units.set(item.inventoryNumber, {
            ...item,
            category: "Other",
            operable: true,
          });
        }
      }
    }
    return Array.from(units.values())
      .sort(
        (a, b) =>
          categoryCollator.compare(
            categories[a.category] ?? a.category,
            categories[b.category] ?? b.category,
          ) || inventoryCollator.compare(a.inventoryNumber, b.inventoryNumber),
      )
      .map((unit) => ({
        unit,
        searchText:
          `${unit.modelName} ${unit.inventoryNumber}`.toLocaleLowerCase("ru"),
      }));
  }, [inventory, bookings]);

  const { filtered, visibleUnits, visibleOnGrid } = useMemo(() => {
    const normalized = deferredQuery.trim().toLocaleLowerCase("ru");
    const matchingBookings = normalized
      ? indexedBookings
          .filter((entry) => entry.searchText.includes(normalized))
          .map((entry) => entry.booking)
      : bookings;

    const matchingInventory = new Set<string>();
    for (const booking of matchingBookings) {
      for (const item of booking.equipment) {
        matchingInventory.add(item.inventoryNumber);
      }
    }

    const unitsList: CalendarUnit[] = [];
    const onGrid = new Set<string>();
    for (const { unit, searchText } of sortedAllUnits) {
      if (category && unit.category !== category) continue;
      if (
        matchingInventory.has(unit.inventoryNumber) ||
        (!onlyBooked && (!normalized || searchText.includes(normalized)))
      ) {
        unitsList.push(unit);
        onGrid.add(unit.inventoryNumber);
      }
    }
    return {
      filtered: matchingBookings,
      visibleUnits: unitsList,
      visibleOnGrid: onGrid,
    };
  }, [
    deferredQuery,
    indexedBookings,
    bookings,
    sortedAllUnits,
    category,
    onlyBooked,
  ]);

  const selected = useMemo(
    () =>
      selectedId === null
        ? undefined
        : filtered.find(
            (booking) =>
              booking.id === selectedId &&
              booking.equipment.some((item) =>
                visibleOnGrid.has(item.inventoryNumber),
              ),
          ),
    [selectedId, filtered, visibleOnGrid],
  );

  const error = bookingError ?? inventoryError;
  const loading =
    weekLoading ||
    (loadedWeek === null && !bookingError) ||
    (!inventoryReady && !inventoryError);
  const keepTimeline = loadedWeek !== null && inventoryReady;
  const timelineDays = useMemo(
    () =>
      keepTimeline && loadedWeek !== startIso
        ? Array.from({ length: 7 }, (_, index) =>
            addDays(new Date(loadedWeek), index),
          )
        : days,
    [keepTimeline, loadedWeek, startIso, days],
  );

  useEffect(() => {
    if (
      !showMobileDetails &&
      selected &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      bookingDetails.current?.scrollIntoView({ block: "nearest" });
    }
  }, [showMobileDetails, selected]);

  function changeDay(nextDay: Date) {
    const nextWeekMs = weekStart(nextDay).getTime();
    if (nextWeekMs > weekStartMs) {
      setWeekSlide((prev) => ({ dir: "next", seq: (prev?.seq ?? 0) + 1 }));
    } else if (nextWeekMs < weekStartMs) {
      setWeekSlide((prev) => ({ dir: "prev", seq: (prev?.seq ?? 0) + 1 }));
    }
    setDay(nextDay);
    setSelectedId(null);
  }

  const intervalSlideClass =
    weekSlide?.dir === "next"
      ? "design-slide-next"
      : weekSlide?.dir === "prev"
        ? "design-slide-prev"
        : undefined;

  if (!isAuth) {
    return (
      <p className="py-12 text-center text-muted-foreground">Загрузка...</p>
    );
  }

  return (
    <main className="bg-background px-4 pt-4 pb-6 md:pt-5">
      <div className="mx-auto max-w-6xl space-y-4 md:space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <h1 className="design-headline-reveal text-2xl font-bold md:text-3xl">
            Календарь бронирований
          </h1>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 md:flex">
            <Button
              variant="outline"
              size="icon"
              aria-label="Предыдущая неделя"
              onPointerEnter={() => prefetchWeekForDate(addWeeks(day, -1))}
              onFocus={() => prefetchWeekForDate(addWeeks(day, -1))}
              onClick={() => changeDay(addWeeks(day, -1))}
            >
              <ChevronLeft />
            </Button>
            <span
              key={weekStartMs}
              className={cn(
                "text-center text-sm font-semibold md:min-w-28",
                intervalSlideClass,
              )}
            >
              {interval}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Следующая неделя"
              onPointerEnter={() => prefetchWeekForDate(addWeeks(day, 1))}
              onFocus={() => prefetchWeekForDate(addWeeks(day, 1))}
              onClick={() => changeDay(addWeeks(day, 1))}
            >
              <ChevronRight />
            </Button>
            <Button
              variant="outline"
              onPointerEnter={() => prefetchWeekForDate(startOfDay(new Date()))}
              onFocus={() => prefetchWeekForDate(startOfDay(new Date()))}
              onClick={() => changeDay(startOfDay(new Date()))}
            >
              Сегодня
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/85 p-3 md:p-4">
          <div className="relative min-w-0 basis-full md:flex-1 md:basis-auto">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Поиск броней и техники"
              placeholder="Поиск по бронированиям"
              className="pl-9"
            />
          </div>
          <Select
            value={category || "all"}
            onValueChange={(value) => setCategory(value === "all" ? "" : value)}
          >
            <SelectTrigger
              aria-label="Категория техники"
              className="min-w-0 flex-1 md:w-[250px] md:flex-none"
            >
              <Filter className="size-4" />
              <span className="min-w-0 flex-1 truncate text-left">
                <SelectValue placeholder="Категория" />
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все категории</SelectItem>
              {Object.entries(categories).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label
            htmlFor="calendar-only-booked"
            className="flex min-h-9 shrink-0 cursor-pointer items-center gap-2 text-xs font-medium md:px-2 md:text-sm"
          >
            <Checkbox
              id="calendar-only-booked"
              checked={onlyBooked}
              onCheckedChange={(checked) => setOnlyBooked(checked === true)}
            />
            Только с бронями
          </label>
        </div>

        {error && keepTimeline && (
          <ErrorMessage
            message={error}
            onRetry={() => {
              if (bookingError) setBookingsReloadKey((v) => v + 1);
              if (inventoryError) setInventoryReloadKey((v) => v + 1);
            }}
          />
        )}
        {error && !keepTimeline ? (
          <ErrorMessage
            message={error}
            onRetry={() => {
              if (bookingError) setBookingsReloadKey((v) => v + 1);
              if (inventoryError) setInventoryReloadKey((v) => v + 1);
            }}
          />
        ) : loading && !keepTimeline ? (
          <output className="block py-12 text-center text-muted-foreground">
            Загружаем...
          </output>
        ) : (
          <>
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-sm border bg-secondary" />
                Одобрено
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-sm border border-dashed border-muted-foreground" />
                Ожидает
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-sm border border-booking-completed/50 bg-booking-completed/10" />
                Завершено
              </span>
              {keepTimeline && loading && !error && (
                <output>Загружаем неделю…</output>
              )}
            </div>
            <p className="text-xs text-muted-foreground md:hidden">
              Нажмите на полосу, чтобы открыть бронь.
            </p>
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div
                ref={timelineStageRef}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) {
                    event.currentTarget.classList.remove(
                      "design-slide-next",
                      "design-slide-prev",
                    );
                  }
                }}
                className="min-w-0"
              >
                <EquipmentWeek
                  days={timelineDays}
                  busy={keepTimeline && loading}
                  emptyMessage={
                    onlyBooked
                      ? "На этой неделе нет броней для выбранной техники."
                      : "Техника не найдена."
                  }
                  units={visibleUnits}
                  bookings={filtered}
                  compact={false}
                  categoryLabels={categories}
                  selectedId={selected?.id ?? null}
                  onSelect={setSelectedId}
                />
              </div>
              {selected && !showMobileDetails && (
                <aside
                  ref={bookingDetails}
                  aria-label="Детали брони"
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div key={selected.id} className="design-stagger-item">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h2 className="font-semibold">Детали брони</h2>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedId(null)}
                      >
                        Закрыть
                      </Button>
                    </div>
                    <CalendarBookingCard
                      booking={selected}
                      period={formatBookingPeriod(selected)}
                    />
                  </div>
                </aside>
              )}
              {showMobileDetails && (
                <Sheet
                  open={Boolean(selected)}
                  onOpenChange={(open) => {
                    if (!open) setSelectedId(null);
                  }}
                >
                  <SheetContent
                    side="bottom"
                    aria-describedby={undefined}
                    className="max-h-[80dvh] gap-0 rounded-t-2xl"
                  >
                    <SheetHeader>
                      <SheetTitle>Детали брони</SheetTitle>
                    </SheetHeader>
                    {selected && (
                      <div className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                        <CalendarBookingCard
                          booking={selected}
                          period={formatBookingPeriod(selected)}
                        />
                      </div>
                    )}
                  </SheetContent>
                </Sheet>
              )}
              {!selected && (
                <aside className="hidden rounded-xl border border-border bg-card p-4 lg:block">
                  <h2 className="font-semibold">Детали брони</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Выберите бронь на таймлайне, чтобы увидеть время и список
                    техники.
                  </p>
                </aside>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
