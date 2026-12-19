export const STUDIO_TIME_ZONE = "Europe/Moscow";
const STUDIO_UTC_OFFSET = "+03:00";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function localCalendarDatePart(day: Date): string {
  return `${day.getFullYear()}-${pad2(day.getMonth() + 1)}-${pad2(day.getDate())}`;
}

export function utcIsoToStudioDatetimeLocal(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: STUDIO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function studioDatetimeLocalToUtcIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    trimmed,
  );
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "00"] = match;
  const parsed = new Date(
    `${year}-${month}-${day}T${hour}:${minute}:${second}${STUDIO_UTC_OFFSET}`,
  );
  if (!Number.isFinite(parsed.getTime())) return null;
  // Guard against impossible calendar dates like 2026-02-31 rolling over.
  if (
    utcIsoToStudioDatetimeLocal(parsed.toISOString()) !==
    `${year}-${month}-${day}T${hour}:${minute}`
  ) {
    return null;
  }
  return parsed.toISOString();
}

export function studioDateAndTimeToUtcIso(
  date: Date,
  time: string,
): string | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return studioDatetimeLocalToUtcIso(
    `${localCalendarDatePart(date)}T${pad2(hours)}:${pad2(minutes)}`,
  );
}

export function studioDayBoundsMs(day: Date): {
  startMs: number;
  endMs: number;
} {
  const datePart = localCalendarDatePart(day);
  const startMs = Date.parse(`${datePart}T00:00:00${STUDIO_UTC_OFFSET}`);
  return { startMs, endMs: startMs + 24 * 60 * 60 * 1000 };
}

export function formatStudioTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleTimeString("ru-RU", {
    timeZone: STUDIO_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatStudioDayTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("ru-RU", {
    timeZone: STUDIO_TIME_ZONE,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatStudioDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toLocaleString("ru-RU", {
    timeZone: STUDIO_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })} МСК`;
}

export function formatStudioShortDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toLocaleString("ru-RU", {
    timeZone: STUDIO_TIME_ZONE,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })} МСК`;
}

export function formatStudioMediumDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toLocaleString("ru-RU", {
    timeZone: STUDIO_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  })} МСК`;
}

export function formatStudioDateTimeNumeric(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toLocaleString("ru-RU", {
    timeZone: STUDIO_TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  })} МСК`;
}

export function formatStudioDateKey(date: Date): string {
  return date.toLocaleDateString("sv-SE", { timeZone: STUDIO_TIME_ZONE });
}

export function formatStudioYear(date: Date): string {
  return date.toLocaleDateString("en-CA", {
    timeZone: STUDIO_TIME_ZONE,
    year: "numeric",
  });
}
