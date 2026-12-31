"use client";

import { ChevronDown, RefreshCw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { CartEquipmentOption } from "@/app/models/cart/cart";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cartApi } from "@/lib/cartApi";
import {
  formatStudioRange,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

function bookingPeriod(start: string, end: string) {
  const fromIso = studioDatetimeLocalToUtcIso(start);
  const toIso = studioDatetimeLocalToUtcIso(end);
  return fromIso && toIso && Date.parse(fromIso) < Date.parse(toIso)
    ? { start: fromIso, end: toIso }
    : { start: null, end: null };
}

export type PrefetchedInventoryOptions = {
  loaded: boolean;
  options: CartEquipmentOption[];
  error: string | null;
  onRefresh: () => void;
};

export function InventorySelection({
  modelId,
  selectedItemIds,
  startTime,
  endTime,
  editingBookingId,
  disabled,
  onChange,
  presentation = "dropdown",
  trigger = "field",
  onConfirmEmpty,
  prefetched,
}: {
  modelId: number;
  selectedItemIds: number[];
  startTime: string;
  endTime: string;
  editingBookingId: number | null;
  disabled: boolean;
  onChange: (ids: number[]) => Promise<void>;
  presentation?: "dropdown" | "list";
  /** "chip" renders a compact inline pill instead of a full-width field. */
  trigger?: "field" | "chip";
  onConfirmEmpty?: () => Promise<void>;
  prefetched?: PrefetchedInventoryOptions;
}) {
  const [result, setResult] = useState<{
    key: string;
    options: CartEquipmentOption[];
    error: string | null;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { start, end } = bookingPeriod(startTime, endTime);
  const requestKey = `${modelId}:${start}:${end}:${editingBookingId}:${refresh}`;
  const isPrefetched = prefetched !== undefined;

  useEffect(() => {
    if (isPrefetched) return;
    let active = true;
    void cartApi.get_equipment_options(modelId, start, end).then(
      (options) => {
        if (active) setResult({ key: requestKey, options, error: null });
      },
      (error: unknown) => {
        if (active)
          setResult({
            key: requestKey,
            options: [],
            error: getErrorMessage(error, "Не удалось загрузить номера"),
          });
      },
    );
    return () => {
      active = false;
    };
  }, [isPrefetched, modelId, start, end, requestKey]);

  const loaded = isPrefetched ? prefetched.loaded : result?.key === requestKey;
  const loadError = isPrefetched
    ? prefetched.error
    : loaded
      ? (result?.error ?? null)
      : null;
  const options = isPrefetched
    ? prefetched.options
    : loaded
      ? (result?.options ?? [])
      : [];
  const selectedIdSet = new Set(selectedItemIds);
  const optionById = new Map<number, CartEquipmentOption>();
  for (const option of options) {
    optionById.set(option.id, option);
  }
  const query = search.trim().toLocaleLowerCase("ru");
  const filtered = query
    ? options.filter((option) =>
        option.inventoryNumber.toLocaleLowerCase("ru").includes(query),
      )
    : options;
  const selectable = filtered.filter(
    (option) =>
      !option.archived && option.operable && option.available !== false,
  );
  const allSelected =
    selectable.length > 0 &&
    selectable.every((option) => selectedIdSet.has(option.id));
  const missingIds =
    loaded && !loadError
      ? selectedItemIds.filter((id) => !optionById.has(id))
      : [];
  const hasArchivedSelected = options.some(
    (option) => selectedIdSet.has(option.id) && option.archived,
  );
  const hasConflict =
    missingIds.length > 0 ||
    options.some(
      (option) =>
        selectedIdSet.has(option.id) &&
        (option.archived || !option.operable || option.available === false),
    );
  const knownOptions = isPrefetched
    ? prefetched.options
    : (result?.options ?? []);
  const knownOptionById =
    knownOptions === options
      ? optionById
      : new Map(knownOptions.map((option) => [option.id, option]));
  const selectedLabels = selectedItemIds
    .slice(0, 2)
    .map((id) => knownOptionById.get(id)?.inventoryNumber ?? null);
  const summary = selectedLabels.some((label) => label === null)
    ? `Выбрано номеров: ${selectedItemIds.length}`
    : selectedLabels.join(", ") +
      (selectedItemIds.length > 2
        ? ` и ещё ${selectedItemIds.length - 2}`
        : "");

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setSearch("");
  }

  async function confirm() {
    if (disabled) return;
    if (selectedItemIds.length === 0 && onConfirmEmpty) await onConfirmEmpty();
    changeOpen(false);
  }

  const panel = (
    <div className="flex min-h-0 flex-col">
      <div className="relative border-b border-border/60">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
        />
        <input
          type="search"
          aria-label="Поиск по инвентарному номеру"
          placeholder="Найти инвентарный номер…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10 w-full rounded-t-lg bg-transparent pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2 text-xs">
        <button
          type="button"
          className="font-medium text-primary-text hover:underline disabled:pointer-events-none disabled:opacity-40"
          disabled={
            disabled ||
            !loaded ||
            !!loadError ||
            selectable.length === 0 ||
            allSelected
          }
          onClick={() =>
            void onChange([
              ...new Set([
                ...selectedItemIds,
                ...selectable.map((option) => option.id),
              ]),
            ])
          }
        >
          {query ? "Выбрать найденные" : "Выбрать все"}
        </button>
        <div className="flex items-center gap-3">
          {selectedItemIds.length > 0 && (
            <button
              type="button"
              disabled={disabled}
              className="text-muted-foreground hover:text-foreground disabled:opacity-40"
              onClick={() => void onChange([])}
            >
              Очистить
            </button>
          )}
          <button
            type="button"
            aria-label="Обновить доступность"
            className="rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
            disabled={disabled || !loaded}
            onClick={() => {
              if (isPrefetched) prefetched.onRefresh();
              else setRefresh((value) => value + 1);
            }}
          >
            <RefreshCw className="size-3.5" />
          </button>
        </div>
      </div>
      <div className="max-h-60 min-h-0 overflow-y-auto overscroll-contain p-1">
        {!loaded ? (
          <output className="block px-2 py-5 text-center text-sm text-muted-foreground">
            Загрузка номеров…
          </output>
        ) : loadError ? (
          <p className="px-2 py-3 text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : (
          <fieldset disabled={disabled}>
            <legend className="sr-only">
              Выберите экземпляры оборудования
            </legend>
            {filtered.map((option) => {
              const checked = selectedIdSet.has(option.id);
              const unavailable =
                Boolean(option.archived) ||
                !option.operable ||
                option.available === false;
              const status = option.archived
                ? "Удалён из каталога"
                : !option.operable
                  ? "Неисправен"
                  : option.available === false
                    ? "Занят"
                    : option.available === true
                      ? "Свободен"
                      : "Исправен";
              const conflicts =
                !option.archived && option.conflicts?.length
                  ? option.conflicts
                  : [];
              const visibleConflicts = conflicts.slice(0, 2);
              const extraConflicts = conflicts.length - visibleConflicts.length;
              return (
                <div
                  key={option.id}
                  className={cn(
                    "rounded-md transition-colors hover:bg-secondary",
                    checked && "bg-primary/[0.06]",
                  )}
                >
                  <label
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 focus-within:ring-2 focus-within:ring-inset focus-within:ring-primary",
                      unavailable &&
                        !checked &&
                        "cursor-not-allowed opacity-55",
                      disabled && "pointer-events-none opacity-60",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      checked={checked}
                      disabled={!checked && unavailable}
                      aria-label={`${option.inventoryNumber}, ${status}`}
                      onChange={() =>
                        void onChange(
                          checked
                            ? selectedItemIds.filter((id) => id !== option.id)
                            : [...selectedItemIds, option.id],
                        )
                      }
                    />
                    <span className="min-w-0 flex-1 break-all font-mono text-sm">
                      {option.inventoryNumber}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-[11px]",
                        unavailable
                          ? checked
                            ? "text-destructive"
                            : "text-muted-foreground"
                          : "text-emerald-700 dark:text-emerald-400",
                      )}
                    >
                      {status}
                    </span>
                  </label>
                  {visibleConflicts.length > 0 && (
                    <div className="space-y-1 px-2 pb-2 pl-8 text-[11px] leading-snug text-muted-foreground">
                      {visibleConflicts.map((conflict) => {
                        const handle = conflict.telegramUsername
                          ?.trim()
                          .replace(/^@/, "");
                        return (
                          <div
                            key={`${conflict.bookingId}-${conflict.startTime}`}
                            className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"
                          >
                            <span className="font-medium text-foreground/85">
                              {conflict.userName}
                            </span>
                            {handle && (
                              <a
                                href={`https://t.me/${encodeURIComponent(handle)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-primary-text hover:underline"
                              >
                                {`@${handle}`}
                              </a>
                            )}
                            <span>
                              ·{" "}
                              {formatStudioRange(
                                conflict.startTime,
                                conflict.endTime,
                              )}
                            </span>
                            {conflict.status === "Pending" && (
                              <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                ожидает
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {extraConflicts > 0 && (
                        <div className="text-[10px] text-muted-foreground">
                          и ещё {extraConflicts} пересеч.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {missingIds.map((id) => (
              <label
                key={id}
                className="flex items-center gap-2 rounded-md px-2 py-2 text-xs text-destructive"
              >
                <input
                  type="checkbox"
                  checked
                  onChange={() =>
                    void onChange(
                      selectedItemIds.filter((selected) => selected !== id),
                    )
                  }
                />
                Экземпляр недоступен (ID {id}). Снимите выбор.
              </label>
            ))}
            {filtered.length === 0 && missingIds.length === 0 && (
              <p className="px-2 py-5 text-center text-sm text-muted-foreground">
                {query ? "Номер не найден" : "У модели пока нет экземпляров."}
              </p>
            )}
          </fieldset>
        )}
      </div>
      {presentation === "dropdown" && (
        <div className="flex items-center justify-between border-t border-border/60 px-3 py-2">
          <span className="text-xs text-muted-foreground">
            Выбрано: {selectedItemIds.length}
          </span>
          <button
            type="button"
            disabled={disabled}
            className="text-xs font-medium text-primary-text hover:underline disabled:opacity-40"
            onClick={() => void confirm()}
          >
            {selectedItemIds.length === 0 && onConfirmEmpty
              ? "Удалить из брони"
              : "Готово"}
          </button>
        </div>
      )}
    </div>
  );

  if (presentation === "list")
    return (
      <div className="overflow-hidden rounded-lg border border-border">
        {panel}
      </div>
    );

  const isEmpty = selectedItemIds.length === 0;
  const chipLabels =
    loaded && !loadError
      ? selectedItemIds.map((id) => {
          const option = optionById.get(id);
          return {
            id,
            label: option?.inventoryNumber ?? `ID ${id}`,
            unavailable:
              !option ||
              Boolean(option.archived) ||
              !option.operable ||
              option.available === false,
          };
        })
      : null;

  return (
    <div className={cn(trigger === "chip" && "min-w-0")}>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          {trigger === "chip" ? (
            <button
              type="button"
              disabled={disabled}
              aria-label={`Инвентарные номера, выбрано: ${selectedItemIds.length}. Изменить`}
              className="group -m-1 flex max-w-full flex-wrap items-center gap-1.5 rounded-md p-1 text-left focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {isEmpty ? (
                <span className="inline-flex items-center rounded border border-dashed border-destructive/40 px-1.5 py-0.5 text-[11px] text-destructive">
                  Выберите номер
                </span>
              ) : chipLabels ? (
                chipLabels.map(({ id, label, unavailable }) => (
                  <span
                    key={id}
                    className={cn(
                      "inline-flex max-w-full items-center rounded border px-1.5 py-0.5 font-mono text-[11px] transition-colors",
                      unavailable
                        ? "border-destructive/30 bg-destructive/10 text-destructive"
                        : "border-border bg-secondary/40 text-muted-foreground group-hover:border-foreground/20 group-hover:text-foreground",
                    )}
                  >
                    <span className="min-w-0 break-all">{label}</span>
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center rounded border border-border bg-secondary/40 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                  Выбрано: {selectedItemIds.length}
                </span>
              )}
              <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground transition-colors group-hover:text-foreground">
                {isEmpty ? "Выбрать" : "Изменить"}
                <ChevronDown className="size-3" aria-hidden="true" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled}
              aria-label={`Инвентарные номера, выбрано: ${selectedItemIds.length}`}
              className={cn(
                "flex min-h-10 w-full items-center gap-2 rounded-lg border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-secondary/50 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60",
                hasConflict ? "border-destructive/70" : "border-border",
              )}
            >
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  selectedItemIds.length === 0 && "text-muted-foreground",
                )}
              >
                {summary || "Выберите инвентарные номера"}
              </span>
              {selectedItemIds.length > 0 && (
                <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
                  {selectedItemIds.length} шт.
                </span>
              )}
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
            </button>
          )}
        </PopoverTrigger>
        {open && (
          <PopoverContent
            align="start"
            className={cn(
              "flex max-h-[var(--radix-popover-content-available-height)] max-w-[420px] flex-col overflow-hidden rounded-lg p-0",
              trigger === "chip"
                ? "w-[min(20rem,calc(100vw-2rem))]"
                : "w-[var(--radix-popover-trigger-width)]",
            )}
          >
            {panel}
          </PopoverContent>
        )}
      </Popover>
      {hasConflict && (
        <p className="mt-1.5 text-xs text-destructive">
          {hasArchivedSelected || missingIds.length > 0
            ? "Часть выбранных экземпляров удалена из каталога или недоступна. Снимите их выбор или выберите замену."
            : "Проверьте выбранные номера: есть недоступные экземпляры."}
        </p>
      )}
    </div>
  );
}
