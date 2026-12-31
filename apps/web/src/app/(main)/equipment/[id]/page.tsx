"use client";

import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  CircleCheck,
  CircleX,
  Clock,
  Edit3,
  Hash,
  PackagePlus,
  Plus,
  Shield,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import type { CartEquipmentOption } from "@/app/models/cart/cart";
import {
  type EqItemResponseDto,
  EquipmentAccess,
} from "@/app/models/equipment/equipment";
import { ErrorMessage } from "@/components/ErrorMessage";
import { EquipmentPhotos } from "@/components/equipment/EquipmentPhotos";
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useEquipmentBooking } from "@/hooks/use-equipment-booking";
import {
  useEquipmentAvailability,
  useEquipmentDetails,
} from "@/hooks/use-equipment-details";
import { backLabelFor, goBack, readFrom } from "@/lib/backLink";
import {
  formatBookingDuration,
  formatBookingPeriodSummary,
  parseBookingInterval,
} from "@/lib/bookingPeriod";
import { pluralize } from "@/lib/bookingPresentation";
import { cartApi } from "@/lib/cartApi";
import {
  formatStudioRange,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";
import { equipmentApi } from "@/lib/equipmentApi";
import {
  equipmentAccessNames as accessNames,
  equipmentCategoryNames as categoryNames,
} from "@/lib/equipmentPresentation";
import { getEquipmentRecommendations } from "@/lib/equipmentRecommendations";
import { canBookEquipment } from "@/lib/roles";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn, randomId } from "@/lib/utils";

const EquipmentMarkdown = dynamic(
  () =>
    import("@/components/equipment/EquipmentMarkdown").then(
      (mod) => mod.EquipmentMarkdown,
    ),
  { ssr: false },
);

const EquipmentDetailDialogs = dynamic(
  () =>
    import("@/components/equipment/EquipmentDetailDialogs").then(
      (mod) => mod.EquipmentDetailDialogs,
    ),
  { ssr: false },
);

const EquipmentUsageHistory = dynamic(
  () =>
    import("@/components/equipment/EquipmentUsageHistory").then(
      (mod) => mod.EquipmentUsageHistory,
    ),
  { ssr: false },
);

const InventoryPickerDialog = dynamic(
  () =>
    import("@/components/equipment/InventoryPickerDialog").then(
      (mod) => mod.InventoryPickerDialog,
    ),
  { ssr: false },
);

const MARKDOWN_SYNTAX_RE =
  /[*_`[\]#>|~\\]|(?:^|\n)\s*(?:[-+]|\d+\.)\s|(?:^|\n)\s*(?:[-=]{3,})\s*(?:\n|$)|https?:\/\/|www\.|\S+@\S+\.\S+|&(?:[a-z]+|#\d+|#x[0-9a-f]+);/i;

function hasMarkdownSyntax(text: string): boolean {
  return MARKDOWN_SYNTAX_RE.test(text);
}

function PlainDescription({ content }: { content: string }) {
  const paragraphs = content
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <>
      {paragraphs.map((paragraph, index) => (
        <p
          key={`${index}-${paragraph.slice(0, 24)}`}
          className="whitespace-pre-line"
        >
          {paragraph}
        </p>
      ))}
    </>
  );
}

function getInventorySequence(inventoryNumber: string) {
  const parts = inventoryNumber.split("-");
  const sequence = parseInt(parts[parts.length - 1] ?? "", 10);
  return Number.isFinite(sequence) ? sequence : 0;
}

function compareInventoryItems(
  left: EqItemResponseDto,
  right: EqItemResponseDto,
) {
  const sequenceDiff =
    getInventorySequence(left.inventoryNumber) -
    getInventorySequence(right.inventoryNumber);

  return sequenceDiff === 0 ? left.id - right.id : sequenceDiff;
}

type EditableAttribute = {
  id: string;
  key: string;
  value: string;
};

function formatAttributeValue(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

export default function EquipmentDetailPage() {
  const params = useParams<{ id: string }>();
  return <EquipmentDetail key={params.id} modelId={params.id} />;
}

function EquipmentDetail({ modelId }: { modelId: string }) {
  const router = useRouter();
  const from = readFrom(useSearchParams().get("from"));

  const { user } = useAuth();
  const { cartDraft, updateCartDraft, draftConflict } = useCart();
  const isAdmin = user?.role === "Admin";
  const canUseBooking = canBookEquipment(user?.role);

  const {
    model,
    setModel,
    allModels,
    setAllModels,
    items,
    setItems,
    loading,
    error,
  } = useEquipmentDetails(modelId);
  const booking = useEquipmentBooking(allModels);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [editingModel, setEditingModel] = useState(false);
  const [deletingModel, setDeletingModel] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<number | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteModelDialog, setShowDeleteModelDialog] = useState(false);
  const [itemPendingDelete, setItemPendingDelete] =
    useState<EqItemResponseDto | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editAttributes, setEditAttributes] = useState<EditableAttribute[]>([]);

  const {
    appliedPeriod,
    rangeLoading,
    rangeError,
    setRangeError,
    rangeAvailableItems,
    setRangeAvailableItems,
    showDatePicker,
    setShowDatePicker,
    checkPeriod,
    handleClearRange,
  } = useEquipmentAvailability(modelId);

  const [togglingItemId, setTogglingItemId] = useState<number | null>(null);
  const [rangeOptionsById, setRangeOptionsById] = useState<Map<
    number,
    CartEquipmentOption
  > | null>(null);
  const userClearedRangeRef = useRef(false);
  const autoCheckedKeyRef = useRef<string | null>(null);

  const cartPeriod = useMemo(
    () => ({
      startTime: cartDraft.startTime,
      endTime: cartDraft.endTime,
    }),
    [cartDraft.startTime, cartDraft.endTime],
  );
  const hasValidCartPeriod = Boolean(parseBookingInterval(cartPeriod));

  useEffect(() => {
    if (
      !canUseBooking ||
      !hasValidCartPeriod ||
      userClearedRangeRef.current ||
      appliedPeriod !== null
    ) {
      return;
    }
    const key = `${modelId}|${cartPeriod.startTime}|${cartPeriod.endTime}`;
    if (autoCheckedKeyRef.current === key) return;
    autoCheckedKeyRef.current = key;
    void checkPeriod(cartPeriod, { closeDialog: false });
  }, [
    canUseBooking,
    hasValidCartPeriod,
    appliedPeriod,
    modelId,
    cartPeriod,
    checkPeriod,
  ]);

  const pickerPeriod =
    appliedPeriod ??
    (hasValidCartPeriod ? cartPeriod : { startTime: "", endTime: "" });
  const appliedInterval = appliedPeriod
    ? parseBookingInterval(appliedPeriod)
    : null;
  const appliedDuration = appliedInterval
    ? formatBookingDuration(appliedInterval.startMs, appliedInterval.endMs)
    : null;
  const matchesCartPeriod =
    Boolean(appliedPeriod) &&
    appliedPeriod?.startTime === cartPeriod.startTime &&
    appliedPeriod?.endTime === cartPeriod.endTime;

  const isRangeMode = rangeAvailableItems !== null;

  useEffect(() => {
    if (!isRangeMode || !appliedPeriod || !user || !canUseBooking) {
      setRangeOptionsById(null);
      return;
    }
    const numericId = Number(modelId);
    const startIso = studioDatetimeLocalToUtcIso(appliedPeriod.startTime);
    const endIso = studioDatetimeLocalToUtcIso(appliedPeriod.endTime);
    if (
      !Number.isInteger(numericId) ||
      numericId <= 0 ||
      !startIso ||
      !endIso
    ) {
      setRangeOptionsById(null);
      return;
    }
    let active = true;
    void cartApi
      .get_equipment_options(numericId, startIso, endIso)
      .then((options) => {
        if (!active) return;
        setRangeOptionsById(new Map(options.map((opt) => [opt.id, opt])));
      })
      .catch(() => {
        if (active) setRangeOptionsById(null);
      });
    return () => {
      active = false;
    };
  }, [isRangeMode, appliedPeriod, user, canUseBooking, modelId]);

  const itemsToRender = useMemo(() => {
    const list =
      isRangeMode && rangeOptionsById === null
        ? (rangeAvailableItems ?? [])
        : items;
    return [...list].sort(compareInventoryItems);
  }, [isRangeMode, rangeOptionsById, rangeAvailableItems, items]);

  const selectedHistoryItem =
    itemsToRender.find((item) => item.id === selectedItemId) ??
    itemsToRender[0] ??
    null;

  const availableNowCount = useMemo(
    () => items.filter((item) => item.available).length,
    [items],
  );
  const availableInRangeCount = useMemo(
    () => rangeAvailableItems?.length ?? 0,
    [rangeAvailableItems],
  );

  const recommendations = useMemo(
    () => (model ? getEquipmentRecommendations(model, allModels, 4) : []),
    [model, allModels],
  );

  const openEditDialog = () => {
    if (!model) {
      return;
    }

    setAdminError(null);
    setEditName(model.name);
    setEditDescription(model.description ?? "");
    setEditAttributes(
      Object.entries(model.attributes ?? {}).map(([key, value]) => ({
        id: randomId(),
        key,
        value: formatAttributeValue(value),
      })),
    );
    setShowEditDialog(true);
  };

  const addEditAttribute = () => {
    setEditAttributes((prevAttributes) => [
      ...prevAttributes,
      { id: randomId(), key: "", value: "" },
    ]);
  };

  const removeEditAttribute = (index: number) => {
    setEditAttributes((prevAttributes) =>
      prevAttributes.filter((_, currentIndex) => currentIndex !== index),
    );
  };

  const updateEditAttribute = (
    index: number,
    field: "key" | "value",
    value: string,
  ) => {
    setEditAttributes((prevAttributes) =>
      prevAttributes.map((attribute, currentIndex) =>
        currentIndex === index ? { ...attribute, [field]: value } : attribute,
      ),
    );
  };

  const handleCreateItem = async () => {
    if (!model) return;

    try {
      setCreatingItem(true);
      await equipmentApi.create_item(model.id);

      const itemsData = await equipmentApi.get_items_by_model(model.id);
      setItems(itemsData);
    } catch (err) {
      console.error("Ошибка создания экземпляра:", err);
      toast.error(getErrorMessage(err, "Не удалось создать экземпляр"));
    } finally {
      setCreatingItem(false);
    }
  };

  const handleUpdateModelProperties = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!model) {
      return;
    }

    const name = editName.trim();
    const description = editDescription.trim();

    if (!name) {
      setAdminError("Название не может быть пустым");
      return;
    }

    if (description && description.length < 5) {
      setAdminError("Описание должно содержать не менее 5 символов");
      return;
    }

    const attributesObject: Record<string, string> = {};
    const usedAttributeKeys = new Set<string>();

    for (const [index, attribute] of editAttributes.entries()) {
      const key = attribute.key.trim();
      const value = attribute.value.trim();

      if (!key || !value) {
        setAdminError(
          `Заполните название и значение атрибута в строке ${index + 1}`,
        );
        return;
      }

      const normalizedKey = key.toLowerCase();
      if (usedAttributeKeys.has(normalizedKey)) {
        setAdminError(`Атрибут "${key}" указан несколько раз`);
        return;
      }

      usedAttributeKeys.add(normalizedKey);
      attributesObject[key] = value;
    }

    const attributesJson = JSON.stringify(attributesObject);

    try {
      setEditingModel(true);
      setAdminError(null);

      const updatedModel = await equipmentApi.update_model_properties(
        model.id,
        {
          name,
          description,
          attributesJson,
        },
      );

      setModel((current) => ({ ...updatedModel, photos: current?.photos }));
      setAllModels((prevModels) =>
        prevModels.map((item) =>
          item.id === updatedModel.id ? { ...item, ...updatedModel } : item,
        ),
      );
      setShowEditDialog(false);
    } catch (err) {
      setAdminError(
        getErrorMessage(err, "Не удалось обновить свойства оборудования"),
      );
    } finally {
      setEditingModel(false);
    }
  };

  const handleDeleteModel = async () => {
    if (!model) {
      return;
    }

    try {
      setDeletingModel(true);
      setAdminError(null);
      await equipmentApi.delete_model(model.id);
      router.push("/");
    } catch (err) {
      setAdminError(getErrorMessage(err, "Не удалось удалить модель"));
      setShowDeleteModelDialog(false);
    } finally {
      setDeletingModel(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!itemPendingDelete || !model) {
      return;
    }

    try {
      setDeletingItemId(itemPendingDelete.id);
      setAdminError(null);
      await equipmentApi.delete_item(itemPendingDelete.id);
      setItems((prevItems) =>
        prevItems.filter((item) => item.id !== itemPendingDelete.id),
      );
      setRangeAvailableItems((prevItems) =>
        prevItems
          ? prevItems.filter((item) => item.id !== itemPendingDelete.id)
          : null,
      );
      setItemPendingDelete(null);
    } catch (err) {
      setAdminError(getErrorMessage(err, "Не удалось удалить экземпляр"));
      setItemPendingDelete(null);
    } finally {
      setDeletingItemId(null);
    }
  };

  const handleToggleAvailability = async (itemId: number) => {
    try {
      setTogglingItemId(itemId);
      await equipmentApi.toggle_item_available(itemId);

      setItems((prevItems) =>
        prevItems.map((item) =>
          item.id === itemId ? { ...item, available: !item.available } : item,
        ),
      );

      if (rangeAvailableItems) {
        setRangeAvailableItems(
          (prevItems) =>
            prevItems?.map((item) =>
              item.id === itemId
                ? { ...item, available: !item.available }
                : item,
            ) ?? null,
        );
      }
    } catch (error) {
      console.error("Ошибка переключения доступности:", error);
      toast.error(
        getErrorMessage(error, "Не удалось изменить доступность элемента"),
      );
    } finally {
      setTogglingItemId(null);
    }
  };

  const formatDateRange = () => {
    if (!appliedPeriod) return "Выберите период";
    return formatBookingPeriodSummary(appliedPeriod) ?? "Выберите период";
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-background px-4 py-6">
        <div className="max-w-7xl mx-auto flex items-center justify-center h-96">
          <p className="text-muted-foreground">Загрузка...</p>
        </div>
      </main>
    );
  }

  if (error || !model) {
    return (
      <main className="min-h-screen bg-background px-4 py-6">
        <div className="max-w-7xl mx-auto">
          <ErrorMessage message={error || "Оборудование не найдено"} />
          <div className="flex justify-center mt-4">
            <Button onClick={() => goBack(router, from, "/")} variant="outline">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Вернуться назад
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="max-w-7xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => goBack(router, from, "/")}
          className="mb-6"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          {from ? backLabelFor(from) : "Назад к списку"}
        </Button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {adminError && <ErrorMessage message={adminError} />}

            <div
              style={staggerStyle(0)}
              className="design-stagger-item bg-card border border-border rounded-xl p-6"
            >
              <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary-text px-2.5 py-1 rounded-md text-xs font-semibold mb-3">
                {categoryNames[model.category]}
              </span>
              <h1 className="text-3xl font-bold text-foreground">
                {model.name}
              </h1>
              <EquipmentPhotos
                key={model.id}
                modelId={model.id}
                name={model.name}
                photos={model.photos ?? []}
                isAdmin={false}
              />
              {model.description && (
                <div className="mt-5 break-words text-muted-foreground [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_a]:text-primary-text [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:italic [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:my-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_hr]:my-5 [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:p-2 [&_th]:text-left [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6">
                  {hasMarkdownSyntax(model.description) ? (
                    <EquipmentMarkdown content={model.description} />
                  ) : (
                    <PlainDescription content={model.description} />
                  )}
                </div>
              )}
            </div>

            <div
              style={staggerStyle(1)}
              className="design-stagger-item bg-card border border-border rounded-xl p-6"
            >
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-primary-text" />
                Проверка доступности
              </h2>

              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setShowDatePicker(true)}
                  className="w-full flex items-center px-4 sm:px-5 py-4 pr-14 bg-gradient-to-r from-primary/10 to-primary/5 hover:from-primary/15 hover:to-primary/10 border border-primary/20 rounded-xl transition-[background-color,border-color,box-shadow,color] duration-200 ease-[var(--ease-out-expo)] motion-reduce:transition-none cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="w-10 h-10 shrink-0 rounded-lg bg-primary/20 flex items-center justify-center group-hover:scale-110 transition-transform duration-200 ease-[var(--ease-out-expo)] motion-reduce:transition-none">
                      <CalendarIcon className="w-5 h-5 text-primary-text" />
                    </div>
                    <div className="min-w-0 text-left">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground font-medium">
                        <span>Выбранный период</span>
                        {appliedDuration && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium text-foreground">
                            <Clock className="size-3" aria-hidden="true" />
                            {appliedDuration}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold break-words">
                        {rangeLoading
                          ? "Проверяем наличие…"
                          : formatDateRange()}
                      </div>
                    </div>
                  </div>
                </button>
                {(appliedPeriod || isRangeMode) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      userClearedRangeRef.current = true;
                      handleClearRange();
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity"
                    aria-label="Сбросить выбранный период"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>

              {rangeError && (
                <p className="text-xs text-destructive mt-3 flex items-center gap-2">
                  <X className="w-4 h-4 shrink-0" />
                  {rangeError}
                </p>
              )}

              {isRangeMode && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                  <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    Найдено:{" "}
                    {pluralize(availableInRangeCount, {
                      one: "свободный экземпляр",
                      few: "свободных экземпляра",
                      many: "свободных экземпляров",
                    })}{" "}
                    в выбранный период
                  </p>
                  {canUseBooking &&
                    appliedPeriod &&
                    !draftConflict &&
                    (matchesCartPeriod ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        <Check className="size-3.5" aria-hidden="true" />
                        Совпадает с корзиной
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-background/80 text-xs"
                        onClick={() => {
                          updateCartDraft(appliedPeriod);
                          toast.success("Даты применены к корзине");
                        }}
                      >
                        Применить к корзине
                      </Button>
                    ))}
                </div>
              )}
            </div>

            {Object.keys(model.attributes).length > 0 && (
              <div
                style={staggerStyle(2)}
                className="design-stagger-item bg-card border border-border rounded-xl p-6"
              >
                <h2 className="text-lg font-semibold mb-4">
                  Технические характеристики
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {Object.entries(model.attributes).map(([key, value]) => (
                    <div key={key} className="border-l-2 border-primary pl-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                        {key}
                      </div>
                      <div className="text-sm font-semibold text-foreground">
                        {String(value)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(items.length > 0 || isRangeMode) && (
              <div
                style={staggerStyle(3)}
                className="design-stagger-item bg-card border border-border rounded-xl p-4 sm:p-6"
              >
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  Экземпляры оборудования
                </h2>

                <div className="space-y-2">
                  {itemsToRender.length === 0 ? (
                    <div className="text-center py-12 text-sm text-muted-foreground">
                      {isRangeMode
                        ? "Нет доступных экземпляров в выбранный период"
                        : "Нет экземпляров"}
                    </div>
                  ) : (
                    itemsToRender.map((item) => {
                      const rangeOption = isRangeMode
                        ? rangeOptionsById?.get(item.id)
                        : undefined;
                      const rangeConflicts = rangeOption?.conflicts ?? [];
                      const isOperable = item.available;
                      const isBusyInRange =
                        isRangeMode &&
                        isOperable &&
                        (rangeOption
                          ? rangeOption.available === false
                          : !rangeAvailableItems?.some(
                              (freeItem) => freeItem.id === item.id,
                            ));
                      const isAvailable = isRangeMode
                        ? isOperable && !isBusyInRange
                        : isOperable;
                      const isToggling = togglingItemId === item.id;

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5 transition-colors sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-y-0 sm:p-3",
                            isAdmin &&
                              item.id === selectedHistoryItem?.id &&
                              "ring-1 ring-primary",
                            isAvailable
                              ? "bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800"
                              : isBusyInRange
                                ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/70"
                                : "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800",
                          )}
                        >
                          {isAdmin && (
                            <button
                              type="button"
                              className="absolute inset-0 z-0 cursor-pointer rounded-lg transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                              aria-label={`Выбрать экземпляр #${item.inventoryNumber}`}
                              aria-pressed={item.id === selectedHistoryItem?.id}
                              onClick={() => setSelectedItemId(item.id)}
                            />
                          )}
                          <div className="pointer-events-none relative col-start-1 row-start-1 flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                isAvailable
                                  ? "bg-green-500"
                                  : isBusyInRange
                                    ? "bg-amber-500"
                                    : "bg-red-500",
                              )}
                            />
                            <Hash className="size-4 shrink-0 text-muted-foreground" />
                            <span className="break-all font-mono text-sm font-semibold">
                              {item.inventoryNumber}
                            </span>
                          </div>

                          <span
                            className={cn(
                              "pointer-events-none relative col-start-1 row-start-2 pl-10 text-xs font-medium sm:col-start-2 sm:row-start-1 sm:rounded-full sm:px-2.5 sm:py-1 sm:font-semibold",
                              isAvailable
                                ? "text-green-700 dark:text-green-300 sm:bg-green-100 sm:dark:bg-green-900/30"
                                : isBusyInRange
                                  ? "text-amber-800 dark:text-amber-300 sm:bg-amber-100 sm:dark:bg-amber-900/30"
                                  : "text-red-700 dark:text-red-300 sm:bg-red-100 sm:dark:bg-red-900/30",
                            )}
                          >
                            {isRangeMode
                              ? !isOperable
                                ? "Неисправен"
                                : isBusyInRange
                                  ? "Занят в периоде"
                                  : "Свободен в периоде"
                              : isOperable
                                ? "Исправен"
                                : "Неисправен"}
                          </span>

                          {isBusyInRange && rangeConflicts.length > 0 && (
                            <div className="relative z-10 col-span-full mt-1.5 space-y-1 pl-6 text-xs text-muted-foreground">
                              {rangeConflicts.map((conflict) => {
                                const handle = conflict.telegramUsername
                                  ?.trim()
                                  .replace(/^@/, "");
                                return (
                                  <div
                                    key={`${conflict.bookingId}-${conflict.startTime}`}
                                    className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"
                                  >
                                    <span className="font-medium text-foreground">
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
                                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                        ожидает
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {isAdmin && !isRangeMode && (
                            <div className="relative col-start-2 row-span-2 row-start-1 grid grid-cols-2 gap-1 sm:col-start-3 sm:row-span-1 sm:gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  handleToggleAvailability(item.id)
                                }
                                disabled={isToggling}
                                className={cn(
                                  "h-8 w-8 p-0 transition-colors",
                                  isOperable
                                    ? "text-red-600 hover:text-red-700 hover:bg-red-100 dark:hover:bg-red-900/30"
                                    : "text-green-600 hover:text-green-700 hover:bg-green-100 dark:hover:bg-green-900/30",
                                )}
                                title={
                                  isOperable
                                    ? "Отметить неисправным"
                                    : "Отметить исправным"
                                }
                                aria-label={
                                  isOperable
                                    ? "Отметить неисправным"
                                    : "Отметить исправным"
                                }
                              >
                                {isToggling ? (
                                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                ) : isOperable ? (
                                  <CircleX className="h-4 w-4" />
                                ) : (
                                  <CircleCheck className="h-4 w-4" />
                                )}
                              </Button>

                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setItemPendingDelete(item)}
                                disabled={deletingItemId === item.id}
                                className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                title={`Удалить экземпляр ${item.inventoryNumber}`}
                                aria-label={`Удалить экземпляр ${item.inventoryNumber}`}
                              >
                                {deletingItemId === item.id ? (
                                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {isAdmin && selectedHistoryItem && (
                  <EquipmentUsageHistory
                    key={selectedHistoryItem.id}
                    item={selectedHistoryItem}
                  />
                )}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div
              style={staggerStyle(1)}
              className="design-stagger-item bg-card border border-border rounded-xl p-6"
            >
              <h3 className="text-lg font-semibold mb-4">Статистика</h3>
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-muted-foreground">
                      Всего единиц
                    </span>
                    <span className="text-2xl font-bold">{items.length}</span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: "100%" }}
                    />
                  </div>
                </div>

                {!isRangeMode ? (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-muted-foreground">
                        Исправно
                      </span>
                      <span className="text-2xl font-bold text-green-600 dark:text-green-400">
                        {availableNowCount}
                      </span>
                    </div>
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 transition-[width] duration-300 ease-[var(--ease-out-expo)] motion-reduce:transition-none"
                        style={{
                          width: `${items.length > 0 ? (availableNowCount / items.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-muted-foreground">
                        Свободно в период
                      </span>
                      <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                        {availableInRangeCount}
                      </span>
                    </div>
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-[width] duration-300 ease-[var(--ease-out-expo)] motion-reduce:transition-none"
                        style={{
                          width: `${items.length > 0 ? (availableInRangeCount / items.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div
              style={staggerStyle(2)}
              className="design-stagger-item bg-card border border-border rounded-xl p-6"
            >
              <h3 className="text-lg font-semibold mb-4">Уровень доступа</h3>
              <div className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg">
                <Shield
                  className={cn(
                    "w-5 h-5",
                    model.access === EquipmentAccess.User
                      ? "text-green-500"
                      : model.access === EquipmentAccess.Osnova
                        ? "text-yellow-500"
                        : "text-red-500",
                  )}
                />
                <div>
                  <div className="text-sm font-semibold">
                    {accessNames[model.access]}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {model.access === EquipmentAccess.User &&
                      "Доступно всем пользователям"}
                    {model.access === EquipmentAccess.Osnova &&
                      "Доступно только основе"}
                    {model.access === EquipmentAccess.Ronin &&
                      "Требуется сдать экзамен"}
                  </div>
                </div>
              </div>
            </div>

            {recommendations.length > 0 && (
              <div
                style={staggerStyle(3)}
                className="design-stagger-item bg-card border border-border rounded-xl p-5"
              >
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <PackagePlus className="h-4 w-4 text-primary-text" />
                  Можно взять вместе
                </h3>

                <div className="divide-y divide-border">
                  {recommendations.map((recommended, index) => (
                    <div
                      key={recommended.id}
                      style={staggerStyle(index + 3)}
                      className="design-stagger-item flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <Link
                        href={`/equipment/${recommended.id}`}
                        prefetch={false}
                        className="min-w-0 flex-1 text-left transition-[color,translate,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:text-primary-text motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                      >
                        <div className="truncate text-sm font-medium">
                          {recommended.name}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {categoryNames[recommended.category]}
                        </div>
                      </Link>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className={cn(
                          "h-8 shrink-0",
                          booking.isRemoval(recommended.id) &&
                            "text-destructive hover:bg-destructive/10 hover:text-destructive",
                        )}
                        onClick={() => void booking.select(recommended)}
                        title={booking.getLabel(recommended.id)}
                        disabled={booking.isBusy}
                      >
                        {booking.isRemoval(recommended.id) && (
                          <Trash2
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        {booking.getLabel(recommended.id)}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isAdmin && (
              <div
                style={staggerStyle(4)}
                className="design-stagger-item bg-card border border-border rounded-xl p-5"
              >
                <h3 className="mb-3 text-sm font-semibold">Управление</h3>
                <div className="space-y-2">
                  <Button
                    className="w-full justify-start"
                    variant="outline"
                    onClick={openEditDialog}
                  >
                    <Edit3 className="mr-2 h-4 w-4" />
                    Изменить свойства
                  </Button>

                  <Button
                    className="w-full justify-start"
                    variant="outline"
                    onClick={handleCreateItem}
                    disabled={creatingItem}
                  >
                    {creatingItem ? (
                      <>
                        <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                        Создание...
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4 mr-2" />
                        Создать экземпляр
                      </>
                    )}
                  </Button>

                  <Button
                    className="w-full justify-start text-destructive hover:text-destructive"
                    variant="outline"
                    onClick={() => setShowDeleteModelDialog(true)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Удалить модель
                  </Button>
                </div>
              </div>
            )}

            <Button
              style={staggerStyle(isAdmin ? 5 : 4)}
              className={cn(
                "design-stagger-item hidden w-full lg:inline-flex",
                booking.isRemoval(model.id, items.length) &&
                  "text-destructive hover:bg-destructive/10 hover:text-destructive",
              )}
              variant={
                booking.isRemoval(model.id, items.length)
                  ? "outline"
                  : "default"
              }
              size="lg"
              onClick={() => void booking.select(model, items.length)}
              disabled={booking.isBusy}
            >
              {booking.isRemoval(model.id, items.length) ? (
                <Trash2 className="mr-2 size-4" aria-hidden="true" />
              ) : (
                <ShoppingCart className="mr-2 size-4" aria-hidden="true" />
              )}
              {booking.getLabel(model.id, items.length)}
            </Button>
          </div>
        </div>
      </div>

      {typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
            <div className="mx-auto flex max-w-7xl items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{model.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {isRangeMode
                    ? `Свободно: ${availableInRangeCount} из ${items.length}`
                    : `Исправно: ${availableNowCount} из ${items.length}`}
                </p>
              </div>
              <Button
                className={cn(
                  "shrink-0",
                  booking.isRemoval(model.id, items.length) &&
                    "text-destructive hover:bg-destructive/10 hover:text-destructive",
                )}
                variant={
                  booking.isRemoval(model.id, items.length)
                    ? "outline"
                    : "default"
                }
                onClick={() => void booking.select(model, items.length)}
                disabled={booking.isBusy}
              >
                {booking.isRemoval(model.id, items.length) ? (
                  <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
                ) : (
                  <ShoppingCart className="mr-1.5 size-4" aria-hidden="true" />
                )}
                {booking.getLabel(model.id, items.length)}
              </Button>
            </div>
          </div>,
          document.body,
        )}

      {booking.pickerModel && (
        <InventoryPickerDialog
          key={booking.pickerModel.id}
          model={booking.pickerModel}
          onClose={booking.closePicker}
        />
      )}

      {(showDatePicker ||
        showEditDialog ||
        showDeleteModelDialog ||
        itemPendingDelete !== null) && (
        <EquipmentDetailDialogs
          model={model}
          isAdmin={isAdmin}
          showDatePicker={showDatePicker}
          setShowDatePicker={setShowDatePicker}
          period={pickerPeriod}
          rangeLoading={rangeLoading}
          rangeError={rangeError}
          setRangeError={setRangeError}
          onConfirmPeriod={async (next) => {
            userClearedRangeRef.current = false;
            await checkPeriod(next);
          }}
          onClearPeriod={() => {
            userClearedRangeRef.current = true;
            handleClearRange();
          }}
          showShortNoticeWarning={canUseBooking}
          showEditDialog={showEditDialog}
          setShowEditDialog={setShowEditDialog}
          editName={editName}
          setEditName={setEditName}
          editDescription={editDescription}
          setEditDescription={setEditDescription}
          editAttributes={editAttributes}
          onAddEditAttribute={addEditAttribute}
          onRemoveEditAttribute={removeEditAttribute}
          onUpdateEditAttribute={updateEditAttribute}
          onUpdateModelProperties={(event) =>
            void handleUpdateModelProperties(event)
          }
          onPhotosChange={(update) => {
            setModel((current) =>
              current
                ? { ...current, photos: update(current.photos ?? []) }
                : current,
            );
          }}
          editingModel={editingModel}
          adminError={adminError}
          showDeleteModelDialog={showDeleteModelDialog}
          setShowDeleteModelDialog={setShowDeleteModelDialog}
          deletingModel={deletingModel}
          onDeleteModel={() => void handleDeleteModel()}
          itemPendingDelete={itemPendingDelete}
          setItemPendingDelete={setItemPendingDelete}
          deletingItemId={deletingItemId}
          onDeleteItem={() => void handleDeleteItem()}
        />
      )}
    </main>
  );
}
