import { format, isToday, isWeekend } from "date-fns";
import { ru } from "date-fns/locale";
import { Fragment, useLayoutEffect, useRef } from "react";
import type { BookingCalendarItemDto } from "@/app/models/booking/booking";
import { bookingStatusNames } from "@/lib/bookingPresentation";
import {
  formatStudioDayTime,
  formatStudioTime,
  studioDayBoundsMs,
} from "@/lib/dateFormat";
import { cn } from "@/lib/utils";

export type CalendarUnit = {
  modelName: string;
  inventoryNumber: string;
  category: string;
  operable: boolean;
};

type DayMeta = {
  day: Date;
  iso: string;
  startMs: number;
  endMs: number;
  today: boolean;
  weekend: boolean;
  weekdayLabel: string;
  dayNumber: string;
};

type ParsedBooking = {
  booking: BookingCalendarItemDto;
  startMs: number;
  endMs: number;
  startTimeText: string;
  endTimeText: string;
  periodText: string;
};

export function overlapsDay(booking: BookingCalendarItemDto, day: Date) {
  const { startMs, endMs } = studioDayBoundsMs(day);
  return (
    Date.parse(booking.startTime) < endMs &&
    Date.parse(booking.endTime) > startMs
  );
}

export function formatBookingPeriod(booking: BookingCalendarItemDto) {
  return `${formatStudioDayTime(booking.startTime)} — ${formatStudioDayTime(booking.endTime)} МСК`;
}

function getTimelinePosition(time: number, dayMeta: DayMeta[]) {
  for (let index = 0; index < dayMeta.length; index++) {
    const { startMs, endMs } = dayMeta[index];
    if (time < endMs) {
      const elapsed = Math.max(0, time - startMs);
      return index + elapsed / (endMs - startMs);
    }
  }
  return dayMeta.length;
}

function layoutTimeline(bookings: ParsedBooking[], dayMeta: DayMeta[]) {
  const laneEnds: number[] = [];
  const bars = bookings.map((entry) => {
    const start = getTimelinePosition(entry.startMs, dayMeta);
    const end = getTimelinePosition(entry.endMs, dayMeta);
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = end;
    return { entry, start, end, lane };
  });
  return { bars, lanes: Math.max(1, laneEnds.length) };
}

type TimelineLayout = ReturnType<typeof layoutTimeline>;

const dayMetaCache = new WeakMap<
  Date[],
  { todayKey: string; meta: DayMeta[] }
>();
const parsedByInventoryCache = new WeakMap<
  BookingCalendarItemDto[],
  Map<string, ParsedBooking[]>
>();
const timelineLayoutCache = new WeakMap<
  DayMeta[],
  WeakMap<ParsedBooking[], TimelineLayout>
>();

function getDayMeta(days: Date[]): DayMeta[] {
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const cached = dayMetaCache.get(days);
  if (cached && cached.todayKey === todayKey) {
    return cached.meta;
  }
  const meta: DayMeta[] = days.map((day) => {
    const { startMs, endMs } = studioDayBoundsMs(day);
    return {
      day,
      iso: day.toISOString(),
      startMs,
      endMs,
      today: isToday(day),
      weekend: isWeekend(day),
      weekdayLabel: format(day, "EEEEEE", { locale: ru }),
      dayNumber: format(day, "d"),
    };
  });
  dayMetaCache.set(days, { todayKey, meta });
  return meta;
}

function getParsedByInventory(
  bookings: BookingCalendarItemDto[],
): Map<string, ParsedBooking[]> {
  const cached = parsedByInventoryCache.get(bookings);
  if (cached) return cached;
  const byInventory = new Map<string, ParsedBooking[]>();
  for (const booking of bookings) {
    const parsed: ParsedBooking = {
      booking,
      startMs: Date.parse(booking.startTime),
      endMs: Date.parse(booking.endTime),
      startTimeText: formatStudioTime(booking.startTime),
      endTimeText: formatStudioTime(booking.endTime),
      periodText: formatBookingPeriod(booking),
    };
    for (const item of booking.equipment) {
      let reservations = byInventory.get(item.inventoryNumber);
      if (!reservations) {
        reservations = [];
        byInventory.set(item.inventoryNumber, reservations);
      }
      reservations.push(parsed);
    }
  }
  parsedByInventoryCache.set(bookings, byInventory);
  return byInventory;
}

function getCachedTimelineLayout(
  reservations: ParsedBooking[],
  dayMeta: DayMeta[],
): TimelineLayout {
  let byBookings = timelineLayoutCache.get(dayMeta);
  if (!byBookings) {
    byBookings = new WeakMap();
    timelineLayoutCache.set(dayMeta, byBookings);
  }
  const cached = byBookings.get(reservations);
  if (cached) return cached;
  const computed = layoutTimeline(reservations, dayMeta);
  byBookings.set(reservations, computed);
  return computed;
}

const EMPTY_RESERVATIONS: ParsedBooking[] = [];

function slotText(entry: ParsedBooking, dayStartMs: number, dayEndMs: number) {
  const startsToday = entry.startMs >= dayStartMs;
  const endsToday = entry.endMs < dayEndMs;
  if (startsToday && endsToday)
    return `${entry.startTimeText}–${entry.endTimeText}`;
  if (startsToday) return `с ${entry.startTimeText}`;
  if (endsToday) return `до ${entry.endTimeText}`;
  return "Весь день";
}

function findFirstVisibleRow(
  rows: NodeListOf<HTMLElement>,
  headerBottom: number,
): HTMLElement | null {
  let low = 0;
  let high = rows.length - 1;
  let found: HTMLElement | null = null;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const candidate = rows[mid];
    if (candidate.getBoundingClientRect().bottom > headerBottom) {
      found = candidate;
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }
  return found;
}

export function EquipmentWeek({
  days,
  units,
  bookings,
  busy,
  emptyMessage,
  compact,
  categoryLabels,
  selectedId,
  onSelect,
}: {
  days: Date[];
  units: CalendarUnit[];
  bookings: BookingCalendarItemDto[];
  busy: boolean;
  emptyMessage: string;
  compact: boolean;
  categoryLabels: Record<string, string>;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const scrollPosition = useRef({ left: 0, top: 0, unit: "", offset: 0 });
  const scrollRaf = useRef<number | null>(null);
  const week = days[0].getTime();
  const previousWeek = useRef(week);

  function rememberScroll(element: HTMLDivElement) {
    scrollPosition.current.left = element.scrollLeft;
    scrollPosition.current.top = element.scrollTop;
    if (scrollRaf.current !== null) return;
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = null;
      const viewportTop = element.getBoundingClientRect().top;
      const headerBottom =
        element.querySelector("[data-calendar-header]")?.getBoundingClientRect()
          .bottom ?? viewportTop;
      const rows = element.querySelectorAll<HTMLElement>(
        "[data-calendar-unit]",
      );
      const row = findFirstVisibleRow(rows, headerBottom);
      scrollPosition.current = {
        left: element.scrollLeft,
        top: element.scrollTop,
        unit: row?.dataset.calendarUnit ?? "",
        offset: row ? row.getBoundingClientRect().top - viewportTop : 0,
      };
    });
  }

  useLayoutEffect(() => {
    return () => {
      if (scrollRaf.current !== null) {
        cancelAnimationFrame(scrollRaf.current);
        scrollRaf.current = null;
      }
    };
  }, []);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || compact || previousWeek.current === week) return;
    previousWeek.current = week;
    const previous = scrollPosition.current;
    let row: HTMLElement | null = null;
    if (previous.unit) {
      const rows = element.querySelectorAll<HTMLElement>(
        "[data-calendar-unit]",
      );
      for (let index = 0; index < rows.length; index++) {
        if (rows[index].dataset.calendarUnit === previous.unit) {
          row = rows[index];
          break;
        }
      }
    }
    const top = row
      ? element.scrollTop +
        row.getBoundingClientRect().top -
        element.getBoundingClientRect().top -
        previous.offset
      : previous.top;
    element.scrollTo({ left: previous.left, top });
  }, [compact, week]);

  const dayMeta = getDayMeta(days);
  const byInventory = getParsedByInventory(bookings);

  function bookingClass(booking: BookingCalendarItemDto) {
    return cn(
      "rounded-md border px-1.5 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-primary",
      booking.status === "Pending"
        ? "border-dashed border-muted-foreground bg-background"
        : booking.status === "Completed"
          ? "border-booking-completed/50 bg-booking-completed/10"
          : "border-border bg-secondary",
      selectedId === booking.id &&
        "bg-primary/10 ring-1 ring-inset ring-primary",
    );
  }

  return (
    <section
      aria-label="Расписание по инвентарным номерам"
      aria-busy={busy}
      className="min-w-0 overflow-hidden rounded-xl border border-border bg-card"
    >
      <div
        ref={scroller}
        className={cn(
          "max-h-[60vh] overflow-auto",
          !compact && "[overflow-anchor:none]",
        )}
        onScroll={
          compact ? undefined : (event) => rememberScroll(event.currentTarget)
        }
      >
        <div className={compact ? "min-w-[640px]" : "min-w-0 md:min-w-[640px]"}>
          <div
            data-calendar-header
            className={cn(
              "sticky top-0 z-20 grid border-b bg-card text-center text-xs font-medium text-muted-foreground",
              compact
                ? "grid-cols-[128px_repeat(7,minmax(0,1fr))]"
                : "grid-cols-[88px_repeat(7,minmax(0,1fr))] md:grid-cols-[128px_repeat(7,minmax(0,1fr))]",
            )}
          >
            <div className="sticky left-0 z-10 bg-card p-2 text-left">
              Техника
            </div>
            {dayMeta.map((cell) => (
              <div
                aria-current={cell.today ? "date" : undefined}
                key={cell.iso}
                className={cn(
                  "border-l py-2",
                  !compact && cell.weekend && "bg-muted/50",
                  cell.today && "bg-primary/10",
                )}
              >
                <span className="block capitalize">{cell.weekdayLabel}</span>
                <span
                  className={cn(
                    "text-sm font-semibold text-foreground",
                    !compact && cell.today && "text-primary dark:text-blue-300",
                  )}
                >
                  {cell.dayNumber}
                </span>
              </div>
            ))}
          </div>
          {units.length === 0 && (
            <p className="sticky left-0 w-fit px-4 py-8 text-sm text-muted-foreground">
              {emptyMessage}
            </p>
          )}
          {units.map((unit, index) => {
            const reservations =
              byInventory.get(unit.inventoryNumber) ?? EMPTY_RESERVATIONS;
            const timeline = compact
              ? null
              : getCachedTimelineLayout(reservations, dayMeta);
            return (
              <Fragment key={unit.inventoryNumber}>
                {!compact && units[index - 1]?.category !== unit.category && (
                  <div className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                    <div className="sticky left-0 inline-block px-2 py-1.5">
                      {categoryLabels[unit.category] ?? "Прочее"}
                    </div>
                  </div>
                )}
                <div
                  data-calendar-unit={unit.inventoryNumber}
                  className={cn(
                    "grid border-b last:border-b-0",
                    compact
                      ? "grid-cols-[128px_minmax(0,1fr)]"
                      : "grid-cols-[88px_minmax(0,1fr)] md:grid-cols-[128px_minmax(0,1fr)]",
                  )}
                >
                  <div
                    className={cn(
                      "sticky left-0 z-10 flex flex-col justify-center bg-card px-2 text-xs",
                      compact ? "py-0.5" : "py-1.5",
                    )}
                  >
                    <span className="break-words font-semibold">
                      {unit.modelName}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {unit.inventoryNumber}
                    </span>
                    {!unit.operable && (
                      <span className="text-[10px] text-muted-foreground">
                        Неисправно
                      </span>
                    )}
                  </div>
                  <div
                    className={cn(
                      "relative grid grid-cols-7",
                      compact ? "min-h-7" : "min-h-10",
                    )}
                  >
                    {dayMeta.map((cell, dayIndex) => (
                      <div
                        key={cell.iso}
                        style={{ gridColumn: dayIndex + 1 }}
                        className={cn(
                          "row-start-1 min-w-0 border-l",
                          compact && "space-y-0.5 p-0.5",
                          !compact && cell.weekend && "bg-muted/30",
                          cell.today && "bg-primary/5",
                        )}
                      >
                        {compact &&
                          reservations
                            .filter(
                              (entry) =>
                                entry.startMs < cell.endMs &&
                                entry.endMs > cell.startMs,
                            )
                            .map((entry) => {
                              const { booking } = entry;
                              const label = slotText(
                                entry,
                                cell.startMs,
                                cell.endMs,
                              );
                              return (
                                <button
                                  key={booking.id}
                                  type="button"
                                  aria-pressed={selectedId === booking.id}
                                  disabled={busy}
                                  onClick={() => onSelect(booking.id)}
                                  title={`${bookingStatusNames[booking.status]} · ${booking.userName} · ${entry.periodText}`}
                                  aria-label={`${bookingStatusNames[booking.status]}, ${booking.userName}, ${label}`}
                                  className={cn(
                                    "block min-h-5 w-full truncate",
                                    bookingClass(booking),
                                  )}
                                >
                                  {label}
                                </button>
                              );
                            })}
                      </div>
                    ))}
                    {!compact && timeline && (
                      <div
                        className="pointer-events-none col-span-7 col-start-1 row-start-1"
                        style={{ height: timeline.lanes * 36 + 8 }}
                      >
                        {timeline.bars.map(({ entry, start, end, lane }) => {
                          const { booking } = entry;
                          return (
                            <button
                              key={booking.id}
                              type="button"
                              aria-pressed={selectedId === booking.id}
                              disabled={busy}
                              onClick={() => onSelect(booking.id)}
                              title={`${bookingStatusNames[booking.status]} · ${booking.userName} · ${entry.periodText}`}
                              aria-label={`${bookingStatusNames[booking.status]}, ${booking.userName}, ${entry.periodText}`}
                              className={cn(
                                "@container pointer-events-auto absolute h-8 min-w-[7px] truncate text-left",
                                bookingClass(booking),
                                "px-0.5 md:px-1.5",
                              )}
                              style={{
                                top: lane * 36 + 5,
                                left: `min(${(start / 7) * 100}%, calc(100% - 7px))`,
                                width: `${((end - start) / 7) * 100}%`,
                              }}
                            >
                              <span className="hidden truncate @[42px]:block md:block">
                                {booking.userName}
                              </span>
                              <span
                                aria-hidden="true"
                                className="hidden truncate text-[10px] leading-tight text-muted-foreground @[80px]:block"
                              >
                                {entry.startTimeText}–{entry.endTimeText}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
}
