"use client";

import { CalendarDays } from "lucide-react";
import { BookingPeriodPicker } from "@/components/equipment/BookingPeriodPicker";
import { Button } from "@/components/ui/button";
import type { CatalogPeriod } from "@/hooks/use-catalog-availability";
import { formatBookingPeriodSummary } from "@/lib/bookingPeriod";

type CatalogDatesProps = {
  period: CatalogPeriod;
  disabled: boolean;
  canBook: boolean;
  onChange: (period: CatalogPeriod) => void;
};

export function CatalogDates({
  period,
  disabled,
  onChange,
  canBook,
}: CatalogDatesProps) {
  const summary = formatBookingPeriodSummary(period);

  return (
    <BookingPeriodPicker
      period={period}
      disabled={disabled}
      onChange={onChange}
      title="Даты съёмки"
      description={
        canBook
          ? "Выберите один день или период. Время московское. Даты изменятся и в корзине."
          : "Выберите один день или период. Время московское."
      }
      submitLabel="Показать свободные"
      showShortNoticeWarning={canBook}
      trigger={
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="h-auto min-h-9 whitespace-normal border-primary/40 text-xs text-primary-text sm:text-sm"
        >
          <CalendarDays aria-hidden="true" />
          {summary ?? "Выбрать даты съёмки"}
        </Button>
      }
    />
  );
}
