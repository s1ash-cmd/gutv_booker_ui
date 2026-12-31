"use client";

import {
  AlertTriangle,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Layers,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShoppingCart,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import type { CartEquipmentOption } from "@/app/models/cart/cart";
import type { EquipmentPresetDto } from "@/app/models/preset/preset";
import { ErrorMessage } from "@/components/ErrorMessage";
import { BookingPeriodPicker } from "@/components/equipment/BookingPeriodPicker";
import { categoryIcons } from "@/components/equipment/categoryIcons";
import { InventorySelection } from "@/components/equipment/InventorySelection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import {
  type BookingPeriod,
  formatBookingPeriodSummary,
  parseBookingInterval,
} from "@/lib/bookingPeriod";
import { pluralize, unitForms } from "@/lib/bookingPresentation";
import { cartApi } from "@/lib/cartApi";
import { studioDatetimeLocalToUtcIso } from "@/lib/dateFormat";
import {
  autoSelectPresetItems,
  getPresetItemAccessState,
  isOptionSelectable,
} from "@/lib/presetSelection";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

function hasGraphqlErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "details" in err &&
    Array.isArray((err as { details?: unknown }).details) &&
    (
      err as { details: Array<{ extensions?: { code?: string } }> }
    ).details.some((detail) => detail?.extensions?.code === code)
  );
}

type PresetApplyDialogProps = {
  preset: EquipmentPresetDto;
  initialPeriod?: BookingPeriod;
  navigateToCart?: boolean;
  onApplied?: () => void;
  onClose: () => void;
};

export function PresetApplyDialog({
  preset,
  initialPeriod,
  navigateToCart = true,
  onApplied,
  onClose,
}: PresetApplyDialogProps) {
  const router = useRouter();
  const { user } = useAuth();
  const {
    cart,
    cartDraft,
    editingBookingId,
    isCartUpdating,
    getTotalItems,
    applySelectionsToCart,
    refreshCart,
  } = useCart();

  const existingCartItemsCount = getTotalItems();
  const existingCartIdsByModel = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(cart).map(([modelId, item]) => [
          Number(modelId),
          item.selectedItemIds,
        ]),
      ),
    [cart],
  );

  const [period, setPeriod] = useState<BookingPeriod>(() => ({
    startTime: initialPeriod?.startTime || cartDraft.startTime || "",
    endTime: initialPeriod?.endTime || cartDraft.endTime || "",
  }));
  const [replaceCart, setReplaceCart] = useState(
    () => editingBookingId !== null,
  );
  const [applyDefaultReason, setApplyDefaultReason] = useState(() =>
    Boolean(preset.defaultReason?.trim()),
  );
  const [refreshTick, setRefreshTick] = useState(0);
  const [optionsState, setOptionsState] = useState<{
    key: string;
    byModel: Record<number, CartEquipmentOption[]>;
    error: string | null;
  } | null>(null);
  const [selections, setSelections] = useState<Record<number, number[]>>({});
  const [manuallyEdited, setManuallyEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [replacePrompt, setReplacePrompt] = useState<string | null>(null);
  const lastAutoKeyRef = useRef<string | null>(null);

  const modelIds = useMemo(
    () => preset.items.map((item) => item.eqModelId),
    [preset.items],
  );
  const modelIdsKey = useMemo(() => modelIds.join(","), [modelIds]);

  const parsedInterval = useMemo(() => parseBookingInterval(period), [period]);
  const queryPeriod = useMemo(() => {
    if (!parsedInterval) return { start: null, end: null };
    const start = studioDatetimeLocalToUtcIso(period.startTime);
    const end = studioDatetimeLocalToUtcIso(period.endTime);
    return start && end ? { start, end } : { start: null, end: null };
  }, [parsedInterval, period.startTime, period.endTime]);

  const requestKey = `${preset.id}:${modelIdsKey}:${queryPeriod.start}:${queryPeriod.end}:${editingBookingId}:${refreshTick}`;
  const loaded = optionsState?.key === requestKey;
  const loadError = loaded ? (optionsState?.error ?? null) : null;
  const byModel = loaded ? (optionsState?.byModel ?? {}) : {};

  const refreshOptions = useCallback(
    () => setRefreshTick((value) => value + 1),
    [],
  );

  useEffect(() => {
    if (modelIds.length === 0) {
      setOptionsState({ key: requestKey, byModel: {}, error: null });
      return;
    }
    let active = true;
    void cartApi
      .get_equipment_options_batch(modelIds, queryPeriod.start, queryPeriod.end)
      .then(
        (fetched) => {
          if (active) {
            setOptionsState({
              key: requestKey,
              byModel: fetched,
              error: null,
            });
          }
        },
        (error: unknown) => {
          if (active) {
            setOptionsState({
              key: requestKey,
              byModel: {},
              error: getErrorMessage(
                error,
                "Не удалось загрузить свободные экземпляры",
              ),
            });
          }
        },
      );
    return () => {
      active = false;
    };
  }, [modelIds, queryPeriod.start, queryPeriod.end, requestKey]);

  // Auto-select available items once options load for the current request key (or when replace mode changes before manual edits).
  useEffect(() => {
    if (!loaded || loadError) return;
    const autoKey = `${requestKey}:${replaceCart}`;
    if (lastAutoKeyRef.current === autoKey) return;
    if (
      manuallyEdited &&
      lastAutoKeyRef.current?.startsWith(`${requestKey}:`)
    ) {
      return;
    }
    lastAutoKeyRef.current = autoKey;
    const next = autoSelectPresetItems(preset.items, byModel, {
      userRole: user?.role,
      existingCartIdsByModel,
      replaceCart,
    });
    setSelections(next);
    setManuallyEdited(false);
  }, [
    loaded,
    loadError,
    requestKey,
    replaceCart,
    manuallyEdited,
    preset.items,
    byModel,
    user?.role,
    existingCartIdsByModel,
  ]);

  function resetAutoSelection() {
    if (!loaded || loadError) return;
    const next = autoSelectPresetItems(preset.items, byModel, {
      userRole: user?.role,
      existingCartIdsByModel,
      replaceCart,
    });
    setSelections(next);
    setManuallyEdited(false);
    setSubmitError(null);
  }

  const periodSummary = formatBookingPeriodSummary(period);

  const summary = useMemo(() => {
    let requestedTotal = 0;
    let selectedTotal = 0;
    let shortageCount = 0;
    let roninBlockedCount = 0;
    let osnovaWarningCount = 0;
    let invalidSelectedCount = 0;

    for (const item of preset.items) {
      requestedTotal += item.quantity;
      const accessState = getPresetItemAccessState(
        item.modelAccess,
        user?.role,
      );
      const selected = selections[item.eqModelId] ?? [];
      selectedTotal += selected.length;

      if (accessState === "roninBlocked") {
        roninBlockedCount += 1;
        continue;
      }
      if (accessState === "osnovaWarning" && selected.length > 0) {
        osnovaWarningCount += 1;
      }
      if (selected.length < item.quantity) {
        shortageCount += 1;
      }
      if (loaded && !loadError) {
        const optionById = new Map(
          (byModel[item.eqModelId] ?? []).map((opt) => [opt.id, opt]),
        );
        for (const id of selected) {
          const opt = optionById.get(id);
          if (!opt || !isOptionSelectable(opt)) {
            invalidSelectedCount += 1;
          }
        }
      }
    }

    return {
      requestedTotal,
      selectedTotal,
      shortageCount,
      roninBlockedCount,
      osnovaWarningCount,
      invalidSelectedCount,
    };
  }, [preset.items, selections, user?.role, loaded, loadError, byModel]);

  async function submit(forceReplace = replaceCart) {
    if (submitting || isCartUpdating) return;
    const payloadSelections = preset.items
      .map((item) => ({
        eqModelId: item.eqModelId,
        selectedItemIds: selections[item.eqModelId] ?? [],
      }))
      .filter((entry) => entry.selectedItemIds.length > 0);

    if (payloadSelections.length === 0) {
      setSubmitError("Выберите хотя бы один экземпляр оборудования.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setReplacePrompt(null);

    try {
      await applySelectionsToCart({
        selections: payloadSelections,
        replaceCart: forceReplace,
        ...(queryPeriod.start && queryPeriod.end
          ? { startTime: queryPeriod.start, endTime: queryPeriod.end }
          : {}),
        ...(applyDefaultReason && preset.defaultReason?.trim()
          ? { reason: preset.defaultReason.trim() }
          : {}),
      });
      toast.success(
        `«${preset.name}»: добавлено ${pluralize(summary.selectedTotal, unitForms)}`,
      );
      onApplied?.();
      onClose();
      if (navigateToCart) {
        router.push("/cart");
      }
    } catch (error: unknown) {
      if (hasGraphqlErrorCode(error, "CART_REPLACE_REQUIRED")) {
        await refreshCart().catch(() => undefined);
        setReplacePrompt(
          getErrorMessage(
            error,
            "Содержимое корзины изменилось. Подтвердите замену текущей корзины.",
          ),
        );
        return;
      }
      setSubmitError(
        getErrorMessage(error, "Не удалось добавить комплект в корзину"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit =
    loaded &&
    !loadError &&
    !submitting &&
    !isCartUpdating &&
    summary.selectedTotal > 0 &&
    summary.invalidSelectedCount === 0 &&
    (editingBookingId === null || replaceCart);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border/60 px-5 py-4 text-left sm:px-6">
          <div className="mb-1 flex flex-wrap items-center gap-2 pr-6">
            <Badge
              variant={preset.isStudio ? "default" : "secondary"}
              className="gap-1 text-[11px]"
            >
              {preset.isStudio ? (
                <Layers className="size-3" aria-hidden="true" />
              ) : (
                <Bookmark className="size-3" aria-hidden="true" />
              )}
              {preset.isStudio ? "Комплект студии" : "Личный шаблон"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {preset.items.length} поз. ·{" "}
              {pluralize(summary.requestedTotal, unitForms)}
            </span>
          </div>
          <DialogTitle className="text-xl font-semibold">
            {preset.name}
          </DialogTitle>
          {preset.description && (
            <DialogDescription className="text-sm">
              {preset.description}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/35 p-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-muted-foreground">
                Период проверки наличия
              </div>
              <div className="mt-0.5 text-sm font-medium">
                {periodSummary ??
                  "Даты не выбраны — показываются все исправные экземпляры"}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <BookingPeriodPicker
                period={period}
                disabled={submitting}
                onChange={(next) => {
                  setPeriod(next);
                  setManuallyEdited(false);
                }}
                onClear={() => {
                  setPeriod({ startTime: "", endTime: "" });
                  setManuallyEdited(false);
                }}
                allowClear={Boolean(periodSummary)}
                title="Даты съёмки для комплекта"
                description="Выберите период, чтобы автоматически подобрать свободное оборудование."
                submitLabel="Проверить наличие"
                showShortNoticeWarning
                trigger={
                  <Button type="button" variant="outline" size="sm">
                    <CalendarDays className="size-4" aria-hidden="true" />
                    {periodSummary ? "Изменить даты" : "Выбрать даты"}
                  </Button>
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={refreshOptions}
                disabled={!loaded || submitting}
                aria-label="Обновить наличие"
                title="Обновить наличие"
              >
                <RefreshCw
                  className={cn("size-4", !loaded && "animate-spin")}
                />
              </Button>
            </div>
          </div>

          {editingBookingId !== null && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-2">
                  <p>
                    Сейчас в корзине редактируется бронирование #
                    {editingBookingId}. Чтобы применить комплект, нужно заменить
                    текущий черновик редактирования.
                  </p>
                  <label
                    htmlFor="preset-replace-edit-cart"
                    className="flex cursor-pointer items-center gap-2 font-medium"
                  >
                    <Checkbox
                      id="preset-replace-edit-cart"
                      checked={replaceCart}
                      onCheckedChange={(checked) =>
                        setReplaceCart(checked === true)
                      }
                    />
                    Отменить редактирование #{editingBookingId} и заменить
                    корзину этим комплектом
                  </label>
                </div>
              </div>
            </div>
          )}

          {editingBookingId === null && existingCartItemsCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card p-3 text-xs">
              <span className="text-muted-foreground">
                В корзине уже есть{" "}
                <strong className="text-foreground">
                  {pluralize(existingCartItemsCount, unitForms)}
                </strong>
              </span>
              <div className="inline-flex rounded-lg border border-border p-0.5">
                <button
                  type="button"
                  onClick={() => setReplaceCart(false)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    !replaceCart
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Добавить к корзине
                </button>
                <button
                  type="button"
                  onClick={() => setReplaceCart(true)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    replaceCart
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Заменить корзину
                </button>
              </div>
            </div>
          )}

          {loadError && (
            <ErrorMessage message={loadError} onRetry={refreshOptions} />
          )}

          {!loaded ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              <div className="inline-flex items-center gap-2">
                <div className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                Подбираем свободное оборудование…
              </div>
            </div>
          ) : (
            !loadError && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    Подобранное оборудование (можно поправить вручную)
                  </h3>
                  {manuallyEdited && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={resetAutoSelection}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Сбросить автоподбор
                    </Button>
                  )}
                </div>

                <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                  {preset.items.map((item) => {
                    const Icon = categoryIcons[item.modelCategory] ?? Package;
                    const accessState = getPresetItemAccessState(
                      item.modelAccess,
                      user?.role,
                    );
                    const isBlocked = accessState === "roninBlocked";
                    const selectedIds = selections[item.eqModelId] ?? [];
                    const modelOptions = byModel[item.eqModelId] ?? [];
                    const freeCount =
                      modelOptions.filter(isOptionSelectable).length;
                    const isComplete = selectedIds.length >= item.quantity;

                    return (
                      <li
                        key={item.eqModelId}
                        className="flex items-start gap-3 p-3.5"
                      >
                        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/60 text-slate-500 dark:text-slate-300">
                          <Icon className="size-[18px]" aria-hidden="true" />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Link
                              href={`/equipment/${item.eqModelId}`}
                              prefetch={false}
                              className="break-words text-sm font-medium hover:text-primary-text hover:underline"
                            >
                              {item.modelName}
                            </Link>
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                              нужно ×{item.quantity}
                            </span>
                            {isBlocked ? (
                              <span className="inline-flex items-center gap-1 rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
                                <ShieldAlert className="size-3" />
                                Нужен доступ Ronin
                              </span>
                            ) : isComplete ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="size-3" />
                                Выбрано {selectedIds.length} из {item.quantity}
                              </span>
                            ) : selectedIds.length > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                <AlertTriangle className="size-3" />
                                Выбрано {selectedIds.length} из {item.quantity}{" "}
                                (свободно {freeCount})
                              </span>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                {freeCount === 0
                                  ? "Нет свободных экземпляров"
                                  : "Пропущено"}
                              </span>
                            )}
                          </div>

                          {accessState === "osnovaWarning" && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                              Позиция с доступом «Основа» — потребуется
                              подтверждение администратора.
                            </p>
                          )}

                          {!isBlocked && (
                            <div className="pt-0.5">
                              <InventorySelection
                                trigger="chip"
                                modelId={item.eqModelId}
                                selectedItemIds={selectedIds}
                                startTime={period.startTime}
                                endTime={period.endTime}
                                editingBookingId={editingBookingId}
                                disabled={submitting}
                                prefetched={{
                                  loaded,
                                  options: modelOptions,
                                  error: loadError,
                                  onRefresh: refreshOptions,
                                }}
                                onChange={async (ids) => {
                                  setSelections((current) => ({
                                    ...current,
                                    [item.eqModelId]: ids,
                                  }));
                                  setManuallyEdited(true);
                                  setSubmitError(null);
                                }}
                              />
                            </div>
                          )}
                        </div>

                        {!isBlocked && selectedIds.length > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="-mr-1 size-7 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() => {
                              setSelections((current) => ({
                                ...current,
                                [item.eqModelId]: [],
                              }));
                              setManuallyEdited(true);
                            }}
                            disabled={submitting}
                            aria-label={`Пропустить ${item.modelName}`}
                            title="Не добавлять эту позицию"
                          >
                            <X className="size-3.5" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          )}

          {preset.defaultReason && (
            <label
              htmlFor="preset-apply-default-reason"
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-border/60 bg-secondary/25 px-3 py-2 text-xs"
            >
              <Checkbox
                id="preset-apply-default-reason"
                checked={applyDefaultReason}
                onCheckedChange={(checked) =>
                  setApplyDefaultReason(checked === true)
                }
              />
              <span className="min-w-0 flex-1">
                Подставить причину бронирования:{" "}
                <strong className="font-medium text-foreground">
                  «{preset.defaultReason}»
                </strong>
                {!replaceCart && cartDraft.reason.trim() !== "" && (
                  <span className="text-muted-foreground">
                    {" "}
                    (текущая причина в корзине сохранится)
                  </span>
                )}
              </span>
            </label>
          )}

          {summary.shortageCount > 0 && loaded && !loadError && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              По {summary.shortageCount} поз. выбрано меньше экземпляров, чем в
              комплекте. Нажмите на позицию выше, чтобы выбрать другой экземпляр
              или посмотреть, у кого заняты остальные, либо добавьте доступную
              часть.
            </p>
          )}

          {summary.invalidSelectedCount > 0 && (
            <p className="text-xs text-destructive" role="alert">
              Часть выбранных экземпляров недоступна на эти даты. Замените их
              перед добавлением.
            </p>
          )}

          {replacePrompt && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs"
            >
              <p className="text-destructive">{replacePrompt}</p>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={submitting}
                onClick={() => void submit(true)}
              >
                Подтвердить замену корзины
              </Button>
            </div>
          )}

          {submitError && <ErrorMessage message={submitError} />}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-3 border-t border-border/60 px-5 py-3.5 sm:justify-between sm:px-6">
          <span className="text-xs text-muted-foreground sm:text-sm">
            К добавлению:{" "}
            <strong className="font-semibold text-foreground">
              {pluralize(summary.selectedTotal, unitForms)}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={submitting}
            >
              Отмена
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!canSubmit}
              onClick={() => void submit(replaceCart)}
            >
              <ShoppingCart className="size-4" aria-hidden="true" />
              {submitting
                ? "Добавление…"
                : replaceCart
                  ? "Заменить корзину"
                  : "Добавить в корзину"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
