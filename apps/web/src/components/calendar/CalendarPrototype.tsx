"use client";

import {
  addDays,
  addWeeks,
  format,
  isSameDay,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { ru } from "date-fns/locale";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { BookingCalendarItemDto } from "@/app/models/booking/booking";
import { CalendarBookingCard } from "@/components/calendar/CalendarBookingCard";
import {
  type CalendarUnit,
  EquipmentWeek,
  formatBookingPeriod,
  overlapsDay,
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
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const variants = [
  { id: "new", label: "Таймлайн" },
  { id: "2", label: "Плотная сетка" },
  { id: "3", label: "По дням" },
] as const;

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

export function CalendarPrototype({
  variant,
}: {
  variant: (typeof variants)[number]["id"];
}) {
  const router = useRouter();
  const { isAuth, isLoading } = useAuth();
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const bookingDetails = useRef<HTMLElement>(null);
  const timeline = variant === "new";
  const showMobileDetails = useIsMobile() && timeline;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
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
  const start = weekStart(day);
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const startIso = new Date(studioDayBoundsMs(start).startMs).toISOString();
  const endIso = new Date(
    studioDayBoundsMs(addDays(start, 6)).endMs,
  ).toISOString();
  const last = days[6];
  const interval =
    start.getMonth() === last.getMonth()
      ? `${format(start, "d")}–${format(last, "d MMMM", { locale: ru })}`
      : `${format(start, "d MMM", { locale: ru })} — ${format(last, "d MMM", { locale: ru })}`;
  const showEquipment = variant !== "3";

  useEffect(() => {
    if (!isLoading && !isAuth) router.replace("/login");
  }, [isLoading, isAuth, router]);

  useEffect(() => {
    if (!isAuth) return;
    void bookingsReloadKey;
    let active = true;
    setBookingError(null);
    setWeekLoading(true);
    bookingApi
      .get_calendar(startIso, endIso)
      .then((result) => {
        if (!active) return;
        setBookings(result);
        setLoadedWeek(startIso);
      })
      .catch((error: unknown) => {
        if (active)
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

  useEffect(() => {
    if (!isAuth || !showEquipment) return;
    void inventoryReloadKey;
    let active = true;
    setInventoryError(null);
    equipmentApi
      .get_all_items()
      .then((items) => {
        if (!active) return;
        setInventory(
          items.map((item) => ({
            modelName: item.modelName ?? "Оборудование",
            inventoryNumber: item.inventoryNumber,
            category: item.modelCategory ?? "Other",
            operable: item.available,
          })),
        );
        setInventoryReady(true);
      })
      .catch((error: unknown) => {
        if (active)
          setInventoryError(
            getErrorMessage(error, "Не удалось загрузить оборудование"),
          );
      });
    return () => {
      active = false;
    };
  }, [isAuth, showEquipment, inventoryReloadKey]);

  const normalized = query.trim().toLocaleLowerCase("ru");
  const matches = (value: string) =>
    value.toLocaleLowerCase("ru").includes(normalized);
  const filtered = bookings.filter((booking) =>
    matches(
      [
        booking.userName,
        booking.telegramUsername,
        booking.reason,
        ...booking.equipment.map(
          (item) => `${item.modelName} ${item.inventoryNumber}`,
        ),
      ].join(" "),
    ),
  );
  const units = new Map(inventory.map((unit) => [unit.inventoryNumber, unit]));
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
  const matchingInventory = new Set(
    filtered.flatMap((booking) =>
      booking.equipment.map((item) => item.inventoryNumber),
    ),
  );
  const visibleUnits = Array.from(units.values())
    .filter(
      (unit) =>
        (!category || unit.category === category) &&
        (matchingInventory.has(unit.inventoryNumber) ||
          ((!timeline || !onlyBooked) &&
            matches(`${unit.modelName} ${unit.inventoryNumber}`))),
    )
    .sort(
      (a, b) =>
        (timeline
          ? (categories[a.category] ?? a.category).localeCompare(
              categories[b.category] ?? b.category,
              "ru",
            )
          : 0) ||
        a.inventoryNumber.localeCompare(b.inventoryNumber, "ru", {
          numeric: true,
        }),
    );
  const visibleOnGrid = new Set(
    visibleUnits.map((unit) => unit.inventoryNumber),
  );
  const selected = filtered.find(
    (booking) =>
      booking.id === selectedId &&
      booking.equipment.some((item) => visibleOnGrid.has(item.inventoryNumber)),
  );
  const agenda = filtered.filter((booking) => overlapsDay(booking, day));
  const error = bookingError ?? (showEquipment ? inventoryError : null);
  const loading =
    weekLoading ||
    (loadedWeek === null && !bookingError) ||
    (showEquipment && !inventoryReady && !inventoryError);
  const keepTimeline = timeline && loadedWeek !== null && inventoryReady;
  const timelineDays =
    keepTimeline && loadedWeek !== startIso
      ? Array.from({ length: 7 }, (_, index) =>
          addDays(new Date(loadedWeek), index),
        )
      : days;

  useEffect(() => {
    if (
      timeline &&
      !showMobileDetails &&
      selected &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      bookingDetails.current?.scrollIntoView({ block: "nearest" });
    }
  }, [timeline, showMobileDetails, selected]);

  function changeDay(nextDay: Date) {
    if (!timeline && !isSameDay(weekStart(nextDay), start)) setLoadedWeek(null);
    setDay(nextDay);
    setSelectedId(null);
  }

  if (!isAuth || isLoading) {
    return (
      <p className="py-12 text-center text-muted-foreground">Загрузка...</p>
    );
  }

  return (
    <main className="bg-background px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pt-5 md:pb-6">
      <div className="mx-auto max-w-6xl space-y-4 md:space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <h1 className="text-2xl font-bold md:text-3xl">
            Календарь бронирований
          </h1>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 md:flex">
            <Button
              variant="outline"
              size="icon"
              aria-label="Предыдущая неделя"
              onClick={() => changeDay(addWeeks(day, -1))}
            >
              <ChevronLeft />
            </Button>
            <span className="text-center text-sm font-semibold md:min-w-28">
              {interval}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Следующая неделя"
              onClick={() => changeDay(addWeeks(day, 1))}
            >
              <ChevronRight />
            </Button>
            <Button
              variant="outline"
              onClick={() => changeDay(startOfDay(new Date()))}
            >
              Сегодня
            </Button>
          </div>
        </div>

        {!timeline && (
          <nav
            aria-label="Другие виды календаря"
            className="flex flex-wrap gap-1"
          >
            {variants
              .filter((view) => view.id !== "new")
              .map((view) => (
                <Button
                  key={view.id}
                  asChild
                  size="sm"
                  variant={view.id === variant ? "default" : "ghost"}
                >
                  <Link
                    href={`/calendar/${view.id}`}
                    aria-current={view.id === variant ? "page" : undefined}
                  >
                    {view.label}
                  </Link>
                </Button>
              ))}
          </nav>
        )}

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/50 p-3 backdrop-blur md:p-4">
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
          {showEquipment && (
            <Select
              value={category || "all"}
              onValueChange={(value) =>
                setCategory(value === "all" ? "" : value)
              }
            >
              <SelectTrigger
                aria-label="Категория техники"
                className={cn(
                  "min-w-0 flex-1 md:w-[250px] md:flex-none",
                  !timeline && "basis-full md:basis-auto",
                )}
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
          )}
          {timeline && (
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
          )}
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
        ) : showEquipment ? (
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
            {timeline && (
              <p className="text-xs text-muted-foreground md:hidden">
                Нажмите на полосу, чтобы открыть бронь.
              </p>
            )}
            <div
              className={cn(
                "grid items-start gap-5",
                (timeline || selected) && "lg:grid-cols-[minmax(0,1fr)_320px]",
              )}
            >
              {timeline || visibleUnits.length ? (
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
                  compact={!timeline}
                  categoryLabels={categories}
                  selectedId={selected?.id ?? null}
                  onSelect={setSelectedId}
                />
              ) : (
                <p className="py-12 text-center text-muted-foreground">
                  Техника не найдена.
                </p>
              )}
              {selected && !showMobileDetails && (
                <aside
                  ref={bookingDetails}
                  aria-label="Детали брони"
                  className="rounded-xl border border-border bg-card p-4"
                >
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
              {timeline && !selected && (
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
        ) : (
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="grid grid-cols-7 border-b bg-muted/40">
              {days.map((date) => (
                <button
                  key={date.toISOString()}
                  type="button"
                  onClick={() => changeDay(date)}
                  aria-pressed={isSameDay(day, date)}
                  className={cn(
                    "border-r px-1 py-2 text-xs last:border-r-0 hover:bg-secondary",
                    isSameDay(day, date) &&
                      "bg-primary/10 ring-1 ring-inset ring-primary",
                  )}
                >
                  <span className="block capitalize text-muted-foreground">
                    {format(date, "EEEEEE", { locale: ru })}
                  </span>
                  <span className="text-sm font-semibold">
                    {format(date, "d")}
                  </span>
                </button>
              ))}
            </div>
            <div className="space-y-4 p-4">
              <h2 className="flex items-center gap-2 font-semibold">
                <CalendarDays className="size-5 text-primary" />
                {format(day, "d MMMM yyyy", { locale: ru })}
              </h2>
              {agenda.length ? (
                <div className="grid items-start gap-3 md:grid-cols-2">
                  {agenda.map((booking) => (
                    <CalendarBookingCard
                      key={booking.id}
                      booking={booking}
                      period={formatBookingPeriod(booking)}
                    />
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  На этот день ничего не забронировано.
                </p>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
