import { pluralize } from "@/lib/bookingPresentation";
import {
  formatStudioDateKey,
  STUDIO_TIME_ZONE,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";

export type BookingPeriod = {
  startTime: string;
  endTime: string;
};

export type ParsedBookingInterval = {
  start: string;
  end: string;
  startMs: number;
  endMs: number;
};

export type PeriodPresetId = "today" | "tomorrow" | "weekend" | "in3days";

export const DEFAULT_PICKUP_TIME = "10:00";
export const DEFAULT_DROPOFF_TIME = "18:00";

const SHORT_NOTICE_MS = 3 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayForms = {
  one: "день",
  few: "дня",
  many: "дней",
};

const periodRangeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: STUDIO_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const dayShortFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: STUDIO_TIME_ZONE,
});

const dayWithWeekdayFormatter = new Intl.DateTimeFormat("ru-RU", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: STUDIO_TIME_ZONE,
});

export function parseBookingInterval(
  period: BookingPeriod,
): ParsedBookingInterval | null {
  const start = studioDatetimeLocalToUtcIso(period.startTime);
  const end = studioDatetimeLocalToUtcIso(period.endTime);
  if (!start || !end) return null;
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs)
    return null;
  return { start, end, startMs, endMs };
}

export function formatBookingPeriodSummary(
  period: BookingPeriod,
): string | null {
  const interval = parseBookingInterval(period);
  if (!interval) return null;
  return `${periodRangeFormatter.formatRange(new Date(interval.startMs), new Date(interval.endMs))} МСК`;
}

export function formatStudioDayShort(date: Date): string {
  return dayShortFormatter.format(date);
}

export function formatStudioDayWithWeekday(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return String(isoOrDate);
  return dayWithWeekdayFormatter.format(date);
}

export function formatBookingDuration(startMs: number, endMs: number): string {
  const totalMinutes = Math.max(0, Math.round((endMs - startMs) / 60_000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(pluralize(days, dayForms));
  if (hours > 0) parts.push(`${hours} ч`);
  if (minutes > 0 && days === 0) parts.push(`${minutes} мин`);
  return parts.length > 0 ? parts.join(" ") : "меньше минуты";
}

export function getShortNoticeWarning(
  startMs: number,
  nowMs = Date.now(),
): string | null {
  const leadMs = startMs - nowMs;
  if (leadMs < 0) {
    return "Время начала указано в прошлом — проверьте выбранный период.";
  }
  if (leadMs < SHORT_NOTICE_MS) {
    return "До съёмки меньше 3 дней: заявка отправится с предупреждением (по правилам бронировать нужно минимум за 3 дня).";
  }
  return null;
}

function addStudioDays(dateKey: string, deltaDays: number): string {
  const noonMs = Date.parse(`${dateKey}T12:00:00+03:00`);
  return formatStudioDateKey(new Date(noonMs + deltaDays * DAY_MS));
}

function studioWeekday(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDay();
}

function normalizeTime(value: string | undefined, fallback: string): string {
  return /^\d{2}:\d{2}$/.test(value ?? "") ? (value as string) : fallback;
}

export function buildBookingPeriodPreset(
  preset: PeriodPresetId,
  now = new Date(),
  pickupTime = DEFAULT_PICKUP_TIME,
  dropoffTime = DEFAULT_DROPOFF_TIME,
): BookingPeriod {
  const rawPickup = normalizeTime(pickupTime, DEFAULT_PICKUP_TIME);
  const rawDropoff = normalizeTime(dropoffTime, DEFAULT_DROPOFF_TIME);
  const singleDayPickup =
    rawPickup < rawDropoff ? rawPickup : DEFAULT_PICKUP_TIME;
  const singleDayDropoff =
    rawPickup < rawDropoff ? rawDropoff : DEFAULT_DROPOFF_TIME;
  const todayKey = formatStudioDateKey(now);

  if (preset === "today") {
    return {
      startTime: `${todayKey}T${singleDayPickup}`,
      endTime: `${todayKey}T${singleDayDropoff}`,
    };
  }

  if (preset === "tomorrow") {
    const tomorrowKey = addStudioDays(todayKey, 1);
    return {
      startTime: `${tomorrowKey}T${singleDayPickup}`,
      endTime: `${tomorrowKey}T${singleDayDropoff}`,
    };
  }

  if (preset === "weekend") {
    const weekday = studioWeekday(todayKey); // 0 = Sun, 6 = Sat
    const daysToSaturday = weekday === 6 ? 0 : (6 - weekday + 7) % 7;
    const saturdayKey = addStudioDays(todayKey, daysToSaturday);
    const sundayKey = addStudioDays(saturdayKey, 1);
    return {
      startTime: `${saturdayKey}T${rawPickup}`,
      endTime: `${sundayKey}T${rawDropoff}`,
    };
  }

  // "in3days": pick the earliest day at `singleDayPickup` MSK that satisfies >= 72h notice.
  const dayPlus3 = addStudioDays(todayKey, 3);
  const candidateIso = studioDatetimeLocalToUtcIso(
    `${dayPlus3}T${singleDayPickup}`,
  );
  const targetDay =
    candidateIso && Date.parse(candidateIso) - now.getTime() >= SHORT_NOTICE_MS
      ? dayPlus3
      : addStudioDays(todayKey, 4);
  return {
    startTime: `${targetDay}T${singleDayPickup}`,
    endTime: `${targetDay}T${singleDayDropoff}`,
  };
}
