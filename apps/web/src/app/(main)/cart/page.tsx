"use client";

import {
  AlertTriangle,
  BookmarkPlus,
  Calendar,
  CalendarDays,
  ChevronLeft,
  Clock,
  Layers,
  Package,
  PackageSearch,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import dynamic from "next/dynamic";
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
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { PresetsSection } from "@/components/presets/PresetsSection";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useCartCore, useCartDraft } from "@/contexts/CartContext";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  formatBookingDuration,
  formatStudioDayWithWeekday,
  getShortNoticeWarning,
  parseBookingInterval,
} from "@/lib/bookingPeriod";
import { pluralize } from "@/lib/bookingPresentation";
import { cartApi } from "@/lib/cartApi";
import {
  formatStudioTime,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";
import { presetApi } from "@/lib/presetApi";
import { invalidateBookingCaches } from "@/lib/queryCache";
import { canBookEquipment } from "@/lib/roles";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const SaveCartPresetDialog = dynamic(
  () =>
    import("@/components/presets/SaveCartPresetDialog").then(
      (mod) => mod.SaveCartPresetDialog,
    ),
  { ssr: false },
);

const modelPluralRules = new Intl.PluralRules("ru");
const modelForms: Record<string, string> = {
  one: "модель",
  few: "модели",
  many: "моделей",
  other: "модели",
};

const draftFieldLabels: Record<
  "reason" | "startTime" | "endTime" | "comment",
  string
> = {
  reason: "Причина",
  startTime: "Начало (МСК)",
  endTime: "Окончание (МСК)",
  comment: "Комментарий",
};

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

function isBookingChangedError(err: unknown): boolean {
  return hasGraphqlErrorCode(err, "BOOKING_CHANGED");
}

function isReplaceRequiredError(err: unknown): boolean {
  return hasGraphqlErrorCode(err, "CART_REPLACE_REQUIRED");
}

export default function CartPage() {
  const {
    cartDetails,
    updateQuantity,
    setItemSelection,
    clearCart,
    refreshCart,
    prepareBookingEdit,
    resolveDraftConflictKeepRemote,
    resolveDraftConflictApplyLocal,
    draftConflict,
    editingBookingId,
    editingBookingRevision,
    isCartLoading,
    isCartUpdating,
    cartError,
    submitBookingFromCart,
    getTotalItems,
    getCartItems,
  } = useCartCore();
  const { cartDraft, updateCartDraft } = useCartDraft();
  const { user, isAuth, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

  const { reason, startTime, endTime, comment } = cartDraft;
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showSavePresetDialog, setShowSavePresetDialog] = useState(false);
  const [showPresetsPanel, setShowPresetsPanel] = useState(false);
  const [presets, setPresets] = useState<EquipmentPresetDto[]>([]);
  const [presetReload, setPresetReload] = useState(0);
  const [reloadActualConfirm, setReloadActualConfirm] = useState<{
    bookingId: number;
    message: string;
  } | null>(null);
  const submittingRef = useRef(false);
  const updatingItemIdsRef = useRef(new Set<number>());
  const [updatingItemIds, setUpdatingItemIds] = useState<Set<number>>(
    new Set(),
  );
  const canUseBooking = canBookEquipment(user?.role);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch presets when the signed-in user changes.
  useEffect(() => {
    if (!isAuth || !canUseBooking) return;
    let active = true;
    const force = presetReload > 0;
    const cached = !force ? presetApi.peek_list() : null;
    if (cached) {
      setPresets(cached.data);
      if (cached.fresh) {
        return () => {
          active = false;
        };
      }
    }
    void presetApi.list({ force }).then(
      (data) => {
        if (active) setPresets(data);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [isAuth, canUseBooking, user?.id, presetReload]);

  const cartItems = getCartItems();
  const selectedUnits = cartItems.reduce(
    (total, item) => total + item.selectedItemIds.length,
    0,
  );

  // Batch-load availability options for every model in the cart with debounced period changes.
  const debouncedStartTime = useDebouncedValue(startTime, 250);
  const debouncedEndTime = useDebouncedValue(endTime, 250);
  const [optionsRefresh, setOptionsRefresh] = useState(0);
  const refreshOptions = useCallback(
    () => setOptionsRefresh((value) => value + 1),
    [],
  );
  const modelIdsKey = useMemo(
    () =>
      cartItems
        .map((item) => item.model.id)
        .sort((a, b) => a - b)
        .join(","),
    [cartItems],
  );
  const periodForQuery = useMemo(() => {
    const startIso = studioDatetimeLocalToUtcIso(debouncedStartTime);
    const endIso = studioDatetimeLocalToUtcIso(debouncedEndTime);
    return startIso && endIso && Date.parse(startIso) < Date.parse(endIso)
      ? { start: startIso, end: endIso }
      : { start: null, end: null };
  }, [debouncedStartTime, debouncedEndTime]);
  const optionsRequestKey = `${modelIdsKey}:${periodForQuery.start}:${periodForQuery.end}:${editingBookingId}:${optionsRefresh}`;
  const [batchOptions, setBatchOptions] = useState<{
    key: string;
    byModel: Record<number, CartEquipmentOption[]>;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!isAuth || !canUseBooking || isCartLoading || !modelIdsKey) {
      return;
    }
    let active = true;
    const ids = modelIdsKey.split(",").map(Number);
    void cartApi
      .get_equipment_options_batch(
        ids,
        periodForQuery.start,
        periodForQuery.end,
      )
      .then(
        (byModel) => {
          if (active)
            setBatchOptions({ key: optionsRequestKey, byModel, error: null });
        },
        (err: unknown) => {
          if (active)
            setBatchOptions({
              key: optionsRequestKey,
              byModel: {},
              error: getErrorMessage(err, "Не удалось загрузить номера"),
            });
        },
      );
    return () => {
      active = false;
    };
  }, [
    isAuth,
    canUseBooking,
    isCartLoading,
    modelIdsKey,
    periodForQuery.start,
    periodForQuery.end,
    optionsRequestKey,
  ]);
  const batchLoaded = batchOptions?.key === optionsRequestKey;
  const parsedInterval = useMemo(
    () => parseBookingInterval({ startTime, endTime }),
    [startTime, endTime],
  );
  const periodDuration = parsedInterval
    ? formatBookingDuration(parsedInterval.startMs, parsedInterval.endMs)
    : null;
  const shortNoticeWarning = parsedInterval
    ? getShortNoticeWarning(parsedInterval.startMs)
    : null;
  const conflictedModels = useMemo(() => {
    if (!batchLoaded || !batchOptions || batchOptions.error) return [];
    const affected: string[] = [];
    for (const item of cartItems) {
      const options = batchOptions.byModel[item.model.id] ?? [];
      const optionById = new Map(options.map((opt) => [opt.id, opt]));
      const hasConflict = item.selectedItemIds.some((id) => {
        const opt = optionById.get(id);
        return (
          !opt ||
          Boolean(opt.archived) ||
          !opt.operable ||
          opt.available === false
        );
      });
      if (hasConflict) affected.push(item.model.name);
    }
    return affected;
  }, [batchLoaded, batchOptions, cartItems]);

  function convertToISO(datetimeLocal: string): string {
    return studioDatetimeLocalToUtcIso(datetimeLocal) ?? "";
  }

  const clearError = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const runItemUpdate = async (
    modelId: number,
    update: () => Promise<void>,
  ) => {
    if (updatingItemIdsRef.current.has(modelId)) return;

    updatingItemIdsRef.current.add(modelId);
    setUpdatingItemIds(new Set(updatingItemIdsRef.current));

    try {
      await update();
    } catch (error) {
      if (isBookingChangedError(error)) setRevisionConflict(true);
      setErrors((currentErrors) => ({
        ...currentErrors,
        form: getErrorMessage(
          error,
          "Не удалось изменить оборудование в бронировании",
        ),
      }));
    } finally {
      updatingItemIdsRef.current.delete(modelId);
      setUpdatingItemIds(new Set(updatingItemIdsRef.current));
    }
  };

  const validateForm = (): Record<string, string> => {
    const newErrors: Record<string, string> = {};
    const missing = cartItems.filter(
      (item) => item.selectedItemIds.length === 0,
    );
    if (missing.length > 0)
      newErrors.form = `Выберите инвентарные номера: ${missing.map((item) => item.model.name).join(", ")}`;

    if (!reason || reason.trim() === "") {
      newErrors.reason = "Причина бронирования не может быть пустой";
    } else if (reason.trim().length < 3) {
      newErrors.reason = "Причина должна содержать не менее 3 символов";
    }

    if (!startTime) {
      newErrors.startTime = "Укажите дату и время начала";
    }

    if (!endTime) {
      newErrors.endTime = "Укажите дату и время окончания";
    }

    if (startTime && endTime) {
      const startIso = studioDatetimeLocalToUtcIso(startTime);
      const endIso = studioDatetimeLocalToUtcIso(endTime);

      if (!startIso) {
        newErrors.startTime = "Укажите корректную дату и время начала";
      }

      if (!endIso) {
        newErrors.endTime = "Укажите корректную дату и время окончания";
      } else if (startIso && Date.parse(endIso) <= Date.parse(startIso)) {
        newErrors.endTime = "Дата окончания должна быть позже даты начала";
      }
    }

    return newErrors;
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;

    if (cartItems.length === 0) {
      setErrors({ form: "Бронирование пусто" });
      return;
    }

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setRevisionConflict(false);

    try {
      submittingRef.current = true;
      setLoading(true);

      const bookingData = {
        reason: reason.trim(),
        startTime: convertToISO(startTime),
        endTime: convertToISO(endTime),
        comment: comment.trim() || "",
      };

      const result = await submitBookingFromCart(bookingData, editingBookingId);
      invalidateBookingCaches();
      router.push(`/dashboard/bookings/${result.id}`);
    } catch (err: unknown) {
      console.error("Ошибка создания бронирования:", err);
      setRevisionConflict(isBookingChangedError(err));
      setErrors({
        form: getErrorMessage(err, "Не удалось создать бронирование"),
      });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  async function handleClear() {
    if (submittingRef.current) return;
    const bookingId = editingBookingId;
    submittingRef.current = true;
    setLoading(true);
    try {
      await clearCart();
      setErrors({});
      setShowClearConfirm(false);
      if (bookingId) router.push(`/dashboard/bookings/${bookingId}`);
    } catch (error) {
      setShowClearConfirm(false);
      if (isBookingChangedError(error)) setRevisionConflict(true);
      setErrors({
        form: getErrorMessage(error, "Не удалось очистить корзину"),
      });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  async function handleReloadActualBooking() {
    const targetBookingId = reloadActualConfirm?.bookingId ?? editingBookingId;
    if (submittingRef.current || !targetBookingId) return;
    submittingRef.current = true;
    setLoading(true);
    try {
      await prepareBookingEdit(targetBookingId, true);
      setErrors({});
      setRevisionConflict(false);
      setReloadActualConfirm(null);
    } catch (error) {
      if (isReplaceRequiredError(error)) {
        // Another tab changed the cart (e.g. opened a different booking's draft).
        // Refresh so the user sees the current cart and must explicitly confirm replacing it.
        await refreshCart().catch(() => undefined);
        setReloadActualConfirm({
          bookingId: targetBookingId,
          message: getErrorMessage(
            error,
            "Состояние корзины изменилось в другой вкладке. Подтвердите замену текущего черновика.",
          ),
        });
        return;
      }
      setReloadActualConfirm(null);
      setErrors({
        form: getErrorMessage(
          error,
          "Не удалось загрузить актуальную версию бронирования",
        ),
      });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  const reloadActualConfirmDialog = (
    <Dialog
      open={Boolean(reloadActualConfirm)}
      onOpenChange={(open) => {
        if (!open && !loading && !isCartUpdating) setReloadActualConfirm(null);
      }}
    >
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Загрузить актуальную версию бронирования #
            {reloadActualConfirm?.bookingId ?? editingBookingId}?
          </DialogTitle>
          <DialogDescription>
            {reloadActualConfirm?.message ??
              "Текущий черновик в корзине будет заменён актуальным составом и параметрами бронирования с сервера."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setReloadActualConfirm(null)}
            disabled={loading || isCartUpdating}
            className="w-full sm:w-auto"
          >
            Оставить текущий черновик
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleReloadActualBooking()}
            disabled={loading || isCartUpdating}
            className="w-full sm:w-auto"
          >
            {loading ? "Загрузка..." : "Заменить черновик"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const clearConfirmDialog = (
    <Dialog
      open={showClearConfirm}
      onOpenChange={(open) => {
        if (!loading && !isCartUpdating) setShowClearConfirm(open);
      }}
    >
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingBookingId
              ? `Отменить изменение бронирования #${editingBookingId}?`
              : "Очистить корзину?"}
          </DialogTitle>
          <DialogDescription>
            {editingBookingId
              ? "Все несохранённые изменения состава и параметров бронирования будут потеряны."
              : "Все выбранные позиции и заполненные данные формы будут удалены из корзины."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowClearConfirm(false)}
            disabled={loading || isCartUpdating}
            className="w-full sm:w-auto"
          >
            Назад
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleClear()}
            disabled={loading || isCartUpdating}
            className="w-full sm:w-auto"
          >
            {loading
              ? "Обработка..."
              : editingBookingId
                ? "Отменить изменение"
                : "Очистить корзину"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (isAuthLoading) {
    return (
      <main className="bg-background px-4 py-6">
        <div className="max-w-4xl mx-auto text-center py-12 text-muted-foreground">
          Загрузка...
        </div>
      </main>
    );
  }

  if (!isAuth) {
    return (
      <main className="bg-background px-4 py-6">
        <div className="max-w-4xl mx-auto">
          <div className="design-stagger-item text-center py-12 bg-card/30 border border-border/50 rounded-xl">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
              <ShoppingCart className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              Корзина доступна после входа
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Для бронирования оборудования войдите в аккаунт.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <Button asChild>
                <Link href="/login?next=%2Fcart">Войти</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!canUseBooking) {
    return (
      <main className="bg-background px-4 py-6">
        <div className="max-w-4xl mx-auto">
          <div className="design-stagger-item text-center py-12 bg-card/30 border border-border/50 rounded-xl">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
              <ShoppingCart className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              Бронирование оборудования недоступно
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              У вашей роли нет доступа к бронированию оборудования.
            </p>
            <Button onClick={() => router.push("/")}>
              Вернуться в каталог
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (isCartLoading) {
    return (
      <main className="bg-background px-4 py-6">
        <div className="max-w-4xl mx-auto text-center py-12">
          <div className="inline-flex items-center gap-2 text-muted-foreground">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
            <p>Загрузка корзины...</p>
          </div>
        </div>
      </main>
    );
  }

  if (cartError && cartItems.length === 0) {
    return (
      <main className="bg-background px-4 py-6">
        <div className="max-w-4xl mx-auto space-y-4">
          <Button variant="ghost" onClick={() => router.push("/")}>
            <ChevronLeft className="w-4 h-4 mr-2" />
            Назад к каталогу
          </Button>
          <ErrorMessage
            message={cartError}
            onRetry={() => void refreshCart().catch(() => undefined)}
          />
        </div>
      </main>
    );
  }

  if (cartItems.length === 0) {
    return (
      <main className="bg-background px-4 py-6">
        <div className="max-w-4xl mx-auto">
          <Button
            variant="ghost"
            onClick={() => router.push("/")}
            className="mb-6"
          >
            <ChevronLeft className="w-4 h-4 mr-2" />
            Назад к каталогу
          </Button>

          <div className="design-stagger-item text-center py-12 bg-card/30 border border-border/50 rounded-xl">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
              <ShoppingCart className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              {editingBookingId
                ? "В бронировании не осталось оборудования"
                : "Бронирование пусто"}
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              {editingBookingId
                ? "Добавьте хотя бы одну модель или отмените изменение"
                : "Добавьте оборудование для бронирования"}
            </p>
            {errors.form && (
              <ErrorMessage message={errors.form} className="mb-4" />
            )}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                onClick={() => router.push("/")}
                className="w-full max-w-xs sm:w-auto"
              >
                Добавить оборудование
              </Button>
              {editingBookingId && (
                <Button
                  variant="outline"
                  onClick={() => setShowClearConfirm(true)}
                  disabled={loading || isCartUpdating}
                  className="w-full max-w-xs sm:w-auto"
                >
                  Отменить изменение
                </Button>
              )}
            </div>
          </div>
          {clearConfirmDialog}
          {!editingBookingId && presets.length > 0 && (
            <div className="mt-6">
              <PresetsSection
                presets={presets}
                period={{ startTime, endTime }}
                navigateToCart={false}
                onPresetsChanged={() => setPresetReload((value) => value + 1)}
              />
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="bg-background px-4 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() =>
                router.push(
                  editingBookingId
                    ? `/dashboard/bookings/${editingBookingId}`
                    : "/",
                )
              }
              size="icon"
              aria-label="Назад"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="design-headline-reveal text-2xl lg:text-3xl font-bold">
                {editingBookingId
                  ? `Изменение бронирования #${editingBookingId}`
                  : "Бронирование"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {pluralize(getTotalItems(), {
                  one: "позиция",
                  few: "позиции",
                  many: "позиций",
                })}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowClearConfirm(true)}
            disabled={loading || isCartUpdating}
          >
            {editingBookingId ? "Отменить" : "Очистить"}
          </Button>
        </div>

        <section className="design-stagger-item overflow-hidden rounded-xl border border-border bg-card p-4 sm:p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <Package className="size-5 text-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">Оборудование</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {cartItems.length}{" "}
                {modelForms[modelPluralRules.select(cartItems.length)]} в
                бронировании
              </p>
            </div>
            {editingBookingId ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/">
                  <PackageSearch className="size-4" />
                  Добавить
                </Link>
              </Button>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {presets.length > 0 && (
                  <Button
                    type="button"
                    variant={showPresetsPanel ? "secondary" : "outline"}
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    disabled={loading || isCartUpdating}
                    onClick={() => setShowPresetsPanel((current) => !current)}
                  >
                    <Layers className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Комплекты</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  disabled={loading || isCartUpdating || cartItems.length === 0}
                  onClick={() => setShowSavePresetDialog(true)}
                  title="Сохранить текущий набор моделей как личный шаблон"
                >
                  <BookmarkPlus className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">В шаблон</span>
                </Button>
                <span
                  key={selectedUnits}
                  className="design-count-pop shrink-0 rounded-md border border-border px-2 py-1 text-xs tabular-nums text-muted-foreground"
                >
                  {selectedUnits} ед.
                </span>
              </div>
            )}
          </div>

          {!editingBookingId && showPresetsPanel && presets.length > 0 && (
            <div className="mb-5 rounded-xl border border-border/70 bg-secondary/20 p-4">
              <PresetsSection
                presets={presets}
                period={{ startTime, endTime }}
                navigateToCart={false}
                onApplied={() => setShowPresetsPanel(false)}
                onPresetsChanged={() => setPresetReload((value) => value + 1)}
              />
            </div>
          )}

          <ul className="divide-y divide-border">
            {cartItems.map((item, index) => {
              const Icon = categoryIcons[item.model.category] ?? Package;
              const itemDisabled =
                loading || isCartUpdating || updatingItemIds.has(item.model.id);
              return (
                <li
                  key={item.model.id}
                  style={staggerStyle(index)}
                  className="design-stagger-item flex items-start gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/60 text-slate-500 dark:text-slate-300">
                    <Icon className="size-[18px]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/equipment/${item.model.id}?from=%2Fcart`}
                      prefetch={false}
                      className="break-words text-sm font-medium transition-colors duration-150 hover:text-primary-text hover:underline"
                    >
                      {item.model.name}
                    </Link>
                    <div className="mt-2">
                      <InventorySelection
                        trigger="chip"
                        onConfirmEmpty={() =>
                          runItemUpdate(item.model.id, () =>
                            updateQuantity(item.model.id, 0),
                          )
                        }
                        modelId={item.model.id}
                        selectedItemIds={item.selectedItemIds}
                        startTime={startTime}
                        endTime={endTime}
                        editingBookingId={editingBookingId}
                        disabled={itemDisabled}
                        prefetched={{
                          loaded: batchLoaded,
                          options: batchOptions?.byModel[item.model.id] ?? [],
                          error: batchLoaded
                            ? (batchOptions?.error ?? null)
                            : null,
                          onRefresh: refreshOptions,
                        }}
                        onChange={(ids) =>
                          runItemUpdate(item.model.id, () =>
                            setItemSelection(item.model.id, ids),
                          )
                        }
                      />
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="-mt-1 -mr-2 size-8 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      void runItemUpdate(item.model.id, () =>
                        updateQuantity(item.model.id, 0),
                      )
                    }
                    disabled={itemDisabled}
                    aria-label={`Удалить ${item.model.name} из корзины`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <form
          onSubmit={handleSubmit}
          style={staggerStyle(1)}
          className="design-stagger-item bg-card border border-border rounded-xl p-6 space-y-4"
        >
          {editingBookingId && (
            <div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
              После сохранения заявка снова перейдет в статус «Ожидает» и будет
              отправлена администраторам на подтверждение.
            </div>
          )}
          {editingBookingId && editingBookingRevision === null && (
            <div className="rounded-md border border-orange-500/30 bg-orange-500/10 p-3 text-sm text-foreground space-y-2">
              <p>
                Исходная версия редактируемого бронирования #{editingBookingId}{" "}
                неизвестна. Чтобы не перезаписать чужие изменения, загрузите
                актуальную версию перед сохранением.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setReloadActualConfirm({
                      bookingId: editingBookingId,
                      message:
                        "Текущий черновик в корзине будет заменён актуальным составом и параметрами бронирования с сервера.",
                    })
                  }
                  disabled={loading || isCartUpdating}
                >
                  Загрузить актуальную версию
                </Button>
                <Link
                  href={`/dashboard/bookings/${editingBookingId}`}
                  className="text-xs font-medium text-primary-text underline underline-offset-2"
                >
                  Открыть бронирование #{editingBookingId}
                </Link>
              </div>
            </div>
          )}
          {draftConflict && (
            <div
              className="rounded-md border border-orange-500/40 bg-orange-500/10 p-4 text-sm text-foreground space-y-3"
              role="alert"
            >
              <div className="space-y-1">
                <p className="font-medium">
                  Найдены несохранённые локальные правки из другой версии
                  черновика
                </p>
                <p className="text-xs text-muted-foreground">
                  {draftConflict.localEditingBookingId !==
                  draftConflict.remoteEditingBookingId
                    ? "Режим корзины на сервере изменился в другой вкладке. Локальные поля не были подмешаны автоматически."
                    : draftConflict.localEditingBookingRevision === null
                      ? `Исходная версия локальных правок для бронирования #${draftConflict.remoteEditingBookingId} неизвестна. Выберите, оставить актуальные данные сервера или перенести локальные правки.`
                      : `Бронирование #${draftConflict.remoteEditingBookingId} обновилось (версия ${draftConflict.localEditingBookingRevision} → ${draftConflict.remoteEditingBookingRevision ?? "?"}). Локальные правки сохранены отдельно и не подмешаны автоматически.`}
                </p>
              </div>
              <dl className="rounded border border-border/60 bg-background/70 p-2.5 text-xs space-y-1">
                {draftConflict.localDirtyFields.map((field) => (
                  <div key={field} className="flex flex-wrap gap-1.5">
                    <dt className="font-medium text-muted-foreground">
                      {draftFieldLabels[field]}:
                    </dt>
                    <dd className="break-words text-foreground">
                      {draftConflict.localDraft[field] || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    resolveDraftConflictKeepRemote();
                    setRevisionConflict(false);
                    clearError("form");
                  }}
                  disabled={loading || isCartUpdating}
                >
                  Оставить актуальную версию
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    resolveDraftConflictApplyLocal();
                    setRevisionConflict(false);
                    clearError("form");
                  }}
                  disabled={loading || isCartUpdating}
                >
                  Перенести мои правки
                </Button>
              </div>
            </div>
          )}
          <h2 className="text-lg font-semibold mb-4">Детали бронирования</h2>

          {errors.form && (
            <div className="space-y-2">
              <ErrorMessage message={errors.form} />
              {revisionConflict && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {editingBookingId ? (
                    <>
                      <span>Ваш черновик сохранён в корзине.</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setReloadActualConfirm({
                            bookingId: editingBookingId,
                            message:
                              "Текущий черновик в корзине будет заменён актуальным составом и параметрами бронирования с сервера.",
                          })
                        }
                        disabled={loading || isCartUpdating}
                      >
                        Загрузить актуальную версию
                      </Button>
                      <Link
                        href={`/dashboard/bookings/${editingBookingId}`}
                        className="font-medium text-primary-text underline underline-offset-2"
                      >
                        Открыть актуальное бронирование #{editingBookingId}
                      </Link>
                    </>
                  ) : (
                    <>
                      <span>
                        Состояние корзины изменилось в другой вкладке.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRevisionConflict(false);
                          setErrors({});
                          void refreshCart().catch(() => undefined);
                        }}
                        disabled={loading || isCartUpdating}
                      >
                        Обновить корзину
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="reason">
              Причина бронирования <span className="text-destructive">*</span>
            </Label>
            <Input
              id="reason"
              placeholder="Например: Учебная съемка..."
              value={reason}
              onChange={(e) => {
                updateCartDraft({ reason: e.target.value });
                clearError("reason");
              }}
              className={errors.reason ? "border-destructive" : ""}
              disabled={loading || Boolean(draftConflict)}
            />
            {errors.reason && (
              <p className="text-sm text-destructive">{errors.reason}</p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>
                Период бронирования (МСК){" "}
                <span className="text-destructive">*</span>
              </Label>
              {periodDuration && (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  <Clock className="size-3" aria-hidden="true" />
                  {periodDuration}
                </span>
              )}
            </div>

            <BookingPeriodPicker
              period={{ startTime, endTime }}
              disabled={loading || Boolean(draftConflict)}
              title="Период бронирования"
              description="Выберите один день или период и время выдачи и возврата по МСК."
              submitLabel="Применить период"
              onChange={(next) => {
                updateCartDraft({
                  startTime: next.startTime,
                  endTime: next.endTime,
                });
                clearError("startTime");
                clearError("endTime");
              }}
              trigger={
                <button
                  type="button"
                  disabled={loading || Boolean(draftConflict)}
                  className={cn(
                    "w-full rounded-xl border bg-background/60 p-3.5 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                    errors.startTime || errors.endTime
                      ? "border-destructive"
                      : parsedInterval
                        ? "border-primary/35"
                        : "border-input",
                  )}
                >
                  {parsedInterval ? (
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                      <div className="min-w-0">
                        <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Выдача
                        </span>
                        <span className="mt-0.5 block text-sm font-semibold capitalize">
                          {formatStudioDayWithWeekday(parsedInterval.start)},{" "}
                          {formatStudioTime(parsedInterval.start)}
                        </span>
                      </div>
                      <div className="min-w-0 border-t border-border/60 pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                        <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Возврат
                        </span>
                        <span className="mt-0.5 block text-sm font-semibold capitalize">
                          {formatStudioDayWithWeekday(parsedInterval.end)},{" "}
                          {formatStudioTime(parsedInterval.end)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-text">
                        <CalendarDays className="size-4" aria-hidden="true" />
                        Изменить
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                        <CalendarDays
                          className="size-4 shrink-0 text-primary-text"
                          aria-hidden="true"
                        />
                        <span>Выберите даты и время выдачи и возврата</span>
                      </div>
                      <span className="text-xs font-medium text-primary-text">
                        Выбрать
                      </span>
                    </div>
                  )}
                </button>
              }
            />

            {(errors.startTime || errors.endTime) && (
              <p className="text-sm text-destructive" role="alert">
                {errors.startTime ?? errors.endTime}
              </p>
            )}

            {shortNoticeWarning && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span>{shortNoticeWarning}</span>
              </div>
            )}

            {conflictedModels.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Некоторые выбранные экземпляры недоступны на этот период:{" "}
                  <strong className="font-semibold">
                    {conflictedModels.join(", ")}
                  </strong>
                  . Замените номера выше или выберите другие даты.
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="comment">Комментарий (необязательно)</Label>
            <Textarea
              id="comment"
              placeholder="Дополнительная информация..."
              value={comment}
              onChange={(e) => updateCartDraft({ comment: e.target.value })}
              rows={4}
              disabled={loading || Boolean(draftConflict)}
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={loading || isCartUpdating || Boolean(draftConflict)}
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                {editingBookingId ? "Сохранение..." : "Оформление..."}
              </>
            ) : (
              <>
                <Calendar className="w-4 h-4 mr-2" />
                {editingBookingId
                  ? "Сохранить и отправить на подтверждение"
                  : "Создать бронирование"}
              </>
            )}
          </Button>
        </form>
        {clearConfirmDialog}
        {reloadActualConfirmDialog}
        {!editingBookingId && showSavePresetDialog && (
          <SaveCartPresetDialog
            open={showSavePresetDialog}
            cartItems={cartItems.map((item) => ({
              eqModelId: item.model.id,
              quantity:
                item.selectedItemIds.length > 0
                  ? item.selectedItemIds.length
                  : item.quantity,
            }))}
            draftReason={reason}
            savedServerReason={cartDetails.reason}
            onOpenChange={setShowSavePresetDialog}
            onSaved={(saved) => {
              toast.success(`Шаблон «${saved.name}» сохранён`);
              setPresetReload((value) => value + 1);
            }}
          />
        )}
      </div>
    </main>
  );
}
