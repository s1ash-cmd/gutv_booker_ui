export const STUDIO_TIME_ZONE = "Europe/Moscow";
const STUDIO_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const studioDatetimePartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: STUDIO_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const studioTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: STUDIO_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const studioDayTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: STUDIO_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const studioDateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: STUDIO_TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const studioMediumDateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: STUDIO_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

const studioDateTimeNumericFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: STUDIO_TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

const studioDateKeyFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: STUDIO_TIME_ZONE,
});

const studioYearFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDIO_TIME_ZONE,
  year: "numeric",
});

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function localCalendarDatePart(day: Date): string {
  return `${day.getFullYear()}-${pad2(day.getMonth() + 1)}-${pad2(day.getDate())}`;
}

export function utcIsoToStudioDatetimeLocal(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = studioDatetimePartsFormatter.formatToParts(date);
  let year = "";
  let month = "";
  let day = "";
  let hour = "";
  let minute = "";
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
    else if (part.type === "hour") hour = part.value;
    else if (part.type === "minute") minute = part.value;
  }
  return `${year}-${month}-${day}T${hour}:${minute}`;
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
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }
  // Guard against impossible calendar dates like 2026-02-31 rolling over.
  const nominalUtc = new Date(0);
  nominalUtc.setUTCFullYear(year, month - 1, day);
  nominalUtc.setUTCHours(hour, minute, second, 0);
  if (
    nominalUtc.getUTCFullYear() !== year ||
    nominalUtc.getUTCMonth() !== month - 1 ||
    nominalUtc.getUTCDate() !== day
  ) {
    return null;
  }
  return new Date(nominalUtc.getTime() - STUDIO_UTC_OFFSET_MS).toISOString();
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
  const utcMidnight = new Date(0);
  utcMidnight.setUTCFullYear(day.getFullYear(), day.getMonth(), day.getDate());
  utcMidnight.setUTCHours(0, 0, 0, 0);
  const startMs = utcMidnight.getTime() - STUDIO_UTC_OFFSET_MS;
  return { startMs, endMs: startMs + DAY_MS };
}

export function formatStudioTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return studioTimeFormatter.format(date);
}

export function formatStudioDayTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return studioDayTimeFormatter.format(date);
}

export function formatStudioDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${studioDateTimeFormatter.format(date)} МСК`;
}

export function formatStudioShortDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${studioDayTimeFormatter.format(date)} МСК`;
}

export function formatStudioMediumDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${studioMediumDateTimeFormatter.format(date)} МСК`;
}

export function formatStudioDateTimeNumeric(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return `${studioDateTimeNumericFormatter.format(date)} МСК`;
}

export function formatStudioDateKey(date: Date): string {
  return studioDateKeyFormatter.format(date);
}

export function formatStudioYear(date: Date): string {
  return studioYearFormatter.format(date);
}

export function formatStudioRange(
  startValue: string | Date,
  endValue: string | Date,
): string {
  const start =
    typeof startValue === "string" ? new Date(startValue) : startValue;
  const end = typeof endValue === "string" ? new Date(endValue) : endValue;
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${String(startValue)} – ${String(endValue)}`;
  }
  if (formatStudioDateKey(start) === formatStudioDateKey(end)) {
    return `${formatStudioDayTime(start)}–${formatStudioTime(end)} МСК`;
  }
  return `${formatStudioDayTime(start)} – ${formatStudioDayTime(end)} МСК`;
}
