"use client";

import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { BookingPeriod } from "@/lib/bookingPeriod";

const loadPeriodForm = () =>
  import("@/components/equipment/BookingPeriodForm").then(
    (mod) => mod.BookingPeriodForm,
  );

const BookingPeriodForm = dynamic(loadPeriodForm, {
  ssr: false,
  loading: () => (
    <div className="py-10 text-center text-sm text-muted-foreground">
      Загрузка календаря…
    </div>
  ),
});

let preloaded = false;
function preloadPeriodForm() {
  if (preloaded) return;
  preloaded = true;
  void loadPeriodForm().catch(() => {
    preloaded = false;
  });
}

export type BookingPeriodPickerProps = {
  period: BookingPeriod;
  onChange: (period: BookingPeriod) => void | Promise<void>;
  onClear?: () => void;
  disabled?: boolean;
  submitting?: boolean;
  error?: string | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: string;
  submitLabel?: string;
  allowClear?: boolean;
  showShortNoticeWarning?: boolean;
  closeOnSubmit?: boolean;
  trigger?: ReactNode;
};

export function BookingPeriodPicker({
  period,
  onChange,
  onClear,
  disabled = false,
  submitting = false,
  error,
  open: controlledOpen,
  onOpenChange,
  title = "Даты съёмки",
  description = "Выберите один день или период. Время московское.",
  submitLabel = "Применить",
  allowClear = true,
  showShortNoticeWarning = true,
  closeOnSubmit = true,
  trigger,
}: BookingPeriodPickerProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (submitting && !next) return;
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && (
        <DialogTrigger
          asChild
          onPointerEnter={preloadPeriodForm}
          onFocus={preloadPeriodForm}
        >
          {trigger}
        </DialogTrigger>
      )}
      <DialogContent className="flex max-w-[min(24rem,calc(100%-2rem))] flex-col gap-3 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:max-w-sm sm:p-5">
        <DialogHeader className="shrink-0 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <BookingPeriodForm
            key={`${period.startTime}|${period.endTime}`}
            period={period}
            disabled={disabled}
            submitting={submitting}
            submitLabel={submitLabel}
            allowClear={allowClear}
            showShortNoticeWarning={showShortNoticeWarning}
            error={error}
            onChange={async (next) => {
              await onChange(next);
              if (closeOnSubmit) setOpen(false);
            }}
            onClear={() => {
              if (onClear) onClear();
              else void onChange({ startTime: "", endTime: "" });
              setOpen(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
