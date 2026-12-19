import { ru } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  type CatalogPeriod,
  catalogInterval,
} from "@/hooks/use-catalog-availability";
import {
  formatStudioDateKey,
  STUDIO_TIME_ZONE,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";

const day = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: STUDIO_TIME_ZONE,
});

const periodLabel = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: STUDIO_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

function calendarDate(value: string) {
  const iso = studioDatetimeLocalToUtcIso(value);
  return iso ? new Date(iso) : undefined;
}

type DateProps = {
  period: CatalogPeriod;
  disabled: boolean;
  onChange: (period: CatalogPeriod) => void;
};

function DateForm({ period, disabled, onChange }: DateProps) {
  const [range, setRange] = useState<DateRange>(() => ({
    from: calendarDate(period.startTime),
    to: calendarDate(period.endTime),
  }));
  const [pickup, setPickup] = useState(
    period.startTime.slice(11, 16) || "10:00",
  );
  const [dropoff, setDropoff] = useState(
    period.endTime.slice(11, 16) || "18:00",
  );
  const { from, to = from } = range;
  const selection = {
    startTime: from ? `${formatStudioDateKey(from)}T${pickup}` : "",
    endTime: to ? `${formatStudioDateKey(to)}T${dropoff}` : "",
  };
  const valid = catalogInterval(selection);

  return (
    <form
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && !disabled) onChange(selection);
      }}
    >
      <Calendar
        mode="range"
        locale={ru}
        timeZone={STUDIO_TIME_ZONE}
        required
        resetOnSelect
        defaultMonth={from ?? to}
        selected={range}
        onSelect={setRange}
        className="w-full p-0 [--cell-size:2rem]"
      />
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label htmlFor="catalog-pickup" className="grid min-w-0 gap-1.5">
          Выдача{from && `, ${day.format(from)}`}
          <Input
            id="catalog-pickup"
            type="time"
            required
            value={pickup}
            onChange={(event) => setPickup(event.target.value)}
          />
        </label>
        <label htmlFor="catalog-dropoff" className="grid min-w-0 gap-1.5">
          Возврат{to && `, ${day.format(to)}`}
          <Input
            id="catalog-dropoff"
            type="time"
            required
            value={dropoff}
            onChange={(event) => setDropoff(event.target.value)}
          />
        </label>
      </div>
      {from && pickup && dropoff && !valid && (
        <p role="alert" className="text-sm text-destructive">
          Возврат должен быть позже выдачи.
        </p>
      )}
      <div className="flex flex-wrap-reverse justify-end gap-2">
        {(period.startTime || period.endTime) && (
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange({ startTime: "", endTime: "" })}
          >
            Сбросить даты
          </Button>
        )}
        <Button type="submit" className="grow" disabled={!valid || disabled}>
          Показать свободные
        </Button>
      </div>
    </form>
  );
}

export function CatalogDates({
  period,
  disabled,
  onChange,
  canBook,
}: DateProps & { canBook: boolean }) {
  const [open, setOpen] = useState(false);
  const interval = catalogInterval(period);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="h-auto min-h-9 text-xs sm:text-sm whitespace-normal border-primary/40 text-primary dark:text-blue-300"
        >
          <CalendarDays />
          {interval
            ? `${periodLabel.formatRange(new Date(interval.start), new Date(interval.end))} МСК`
            : "Выбрать даты съёмки"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[min(24rem,calc(100%-2rem))] gap-3 p-4 sm:max-w-sm sm:p-5">
        <DialogHeader className="text-left">
          <DialogTitle>Даты съёмки</DialogTitle>
          <DialogDescription>
            Выберите один день или период. Время московское.
            {canBook && " Даты изменятся и в корзине."}
          </DialogDescription>
        </DialogHeader>
        <DateForm
          period={period}
          disabled={disabled}
          onChange={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
