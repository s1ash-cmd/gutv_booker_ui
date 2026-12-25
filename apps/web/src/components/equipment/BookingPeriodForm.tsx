"use client";

import { ru } from "date-fns/locale";
import { AlertTriangle, Clock } from "lucide-react";
import { useId, useState } from "react";
import type { DateRange } from "react-day-picker";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  type BookingPeriod,
  buildBookingPeriodPreset,
  DEFAULT_DROPOFF_TIME,
  DEFAULT_PICKUP_TIME,
  formatBookingDuration,
  formatBookingPeriodSummary,
  formatStudioDayShort,
  getShortNoticeWarning,
  type PeriodPresetId,
  parseBookingInterval,
} from "@/lib/bookingPeriod";
import {
  formatStudioDateKey,
  STUDIO_TIME_ZONE,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";

const PRESETS: { id: PeriodPresetId; label: string }[] = [
  { id: "today", label: "Сегодня" },
  { id: "tomorrow", label: "Завтра" },
  { id: "weekend", label: "Выходные" },
  { id: "in3days", label: "+3 дня" },
];

function calendarDate(value: string) {
  const iso = studioDatetimeLocalToUtcIso(value);
  return iso ? new Date(iso) : undefined;
}

export type BookingPeriodFormProps = {
  period: BookingPeriod;
  disabled: boolean;
  submitting: boolean;
  submitLabel: string;
  allowClear: boolean;
  showShortNoticeWarning: boolean;
  error?: string | null;
  onChange: (period: BookingPeriod) => void | Promise<void>;
  onClear?: () => void;
};

export function BookingPeriodForm({
  period,
  disabled,
  submitting,
  submitLabel,
  allowClear,
  showShortNoticeWarning,
  error,
  onChange,
  onClear,
}: BookingPeriodFormProps) {
  const pickupId = useId();
  const dropoffId = useId();
  const [range, setRange] = useState<DateRange>(() => ({
    from: calendarDate(period.startTime),
    to: calendarDate(period.endTime),
  }));
  const [month, setMonth] = useState<Date>(
    () =>
      calendarDate(period.startTime) ??
      calendarDate(period.endTime) ??
      new Date(),
  );
  const [pickup, setPickup] = useState(
    period.startTime.slice(11, 16) || DEFAULT_PICKUP_TIME,
  );
  const [dropoff, setDropoff] = useState(
    period.endTime.slice(11, 16) || DEFAULT_DROPOFF_TIME,
  );

  const from = range?.from;
  const to = range?.to ?? from;
  const selection: BookingPeriod = {
    startTime: from ? `${formatStudioDateKey(from)}T${pickup}` : "",
    endTime: to ? `${formatStudioDateKey(to)}T${dropoff}` : "",
  };
  const interval = parseBookingInterval(selection);
  const summary = interval ? formatBookingPeriodSummary(selection) : null;
  const duration = interval
    ? formatBookingDuration(interval.startMs, interval.endMs)
    : null;
  const shortNotice =
    showShortNoticeWarning && interval
      ? getShortNoticeWarning(interval.startMs)
      : null;

  function applyPreset(presetId: PeriodPresetId) {
    const next = buildBookingPeriodPreset(
      presetId,
      new Date(),
      pickup,
      dropoff,
    );
    const nextFrom = calendarDate(next.startTime);
    const nextTo = calendarDate(next.endTime);
    setRange({ from: nextFrom, to: nextTo });
    if (nextFrom) setMonth(nextFrom);
    setPickup(next.startTime.slice(11, 16));
    setDropoff(next.endTime.slice(11, 16));
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (interval && !disabled && !submitting) {
          void onChange(selection);
        }
      }}
    >
      <fieldset className="flex shrink-0 flex-wrap gap-1.5 border-0 p-0">
        <legend className="sr-only">Быстрый выбор дат</legend>
        {PRESETS.map((preset) => (
          <Button
            key={preset.id}
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || submitting}
            onClick={() => applyPreset(preset.id)}
            className="h-7 rounded-full px-2.5 text-xs font-medium"
          >
            {preset.label}
          </Button>
        ))}
      </fieldset>

      <div className="w-full shrink-0">
        <Calendar
          mode="range"
          locale={ru}
          timeZone={STUDIO_TIME_ZONE}
          required
          resetOnSelect
          month={month}
          onMonthChange={setMonth}
          selected={range}
          onSelect={(next) =>
            setRange(next ?? { from: undefined, to: undefined })
          }
          className="w-full p-0 [--cell-size:2.125rem] sm:[--cell-size:2.25rem]"
        />
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-3 text-sm">
        <label htmlFor={pickupId} className="flex min-w-0 flex-col gap-1.5">
          <span className="truncate text-xs font-medium text-muted-foreground">
            Выдача{from && `, ${formatStudioDayShort(from)}`}
          </span>
          <Input
            id={pickupId}
            type="time"
            required
            disabled={disabled || submitting}
            value={pickup}
            onChange={(event) => setPickup(event.target.value)}
            className="flex h-10 w-full max-w-full min-w-0 appearance-none items-center px-2.5 leading-normal [&::-webkit-date-and-time-value]:m-0 [&::-webkit-date-and-time-value]:text-left"
          />
        </label>
        <label htmlFor={dropoffId} className="flex min-w-0 flex-col gap-1.5">
          <span className="truncate text-xs font-medium text-muted-foreground">
            Возврат{to && `, ${formatStudioDayShort(to)}`}
          </span>
          <Input
            id={dropoffId}
            type="time"
            required
            disabled={disabled || submitting}
            value={dropoff}
            onChange={(event) => setDropoff(event.target.value)}
            className="flex h-10 w-full max-w-full min-w-0 appearance-none items-center px-2.5 leading-normal [&::-webkit-date-and-time-value]:m-0 [&::-webkit-date-and-time-value]:text-left"
          />
        </label>
      </div>

      {summary && duration && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs">
          <span className="font-medium text-foreground">{summary}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium text-muted-foreground">
            <Clock className="size-3 shrink-0" aria-hidden="true" />
            {duration}
          </span>
        </div>
      )}

      {shortNotice && (
        <p className="flex shrink-0 items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle
            className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <span>{shortNotice}</span>
        </p>
      )}

      {from && pickup && dropoff && !interval && (
        <p role="alert" className="shrink-0 text-xs text-destructive">
          Возврат должен быть позже выдачи.
        </p>
      )}

      {error && <ErrorMessage message={error} />}

      <div className="flex shrink-0 flex-wrap-reverse justify-end gap-2 pt-1">
        {allowClear && (period.startTime || period.endTime) && (
          <Button
            type="button"
            variant="ghost"
            disabled={disabled || submitting}
            onClick={() => {
              if (onClear) onClear();
              else void onChange({ startTime: "", endTime: "" });
            }}
          >
            Сбросить даты
          </Button>
        )}
        <Button
          type="submit"
          className="grow"
          disabled={!interval || disabled || submitting}
        >
          {submitting ? (
            <span className="inline-flex items-center gap-2">
              <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              Проверяем…
            </span>
          ) : (
            submitLabel
          )}
        </Button>
      </div>
    </form>
  );
}
