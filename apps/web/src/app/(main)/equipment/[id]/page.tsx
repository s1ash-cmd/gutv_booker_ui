"use client";

import { format } from "date-fns";
import { ru } from "date-fns/locale";
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  CircleCheck,
  CircleX,
  Edit3,
  Hash,
  PackagePlus,
  Plus,
  Shield,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import {
  type EqItemResponseDto,
  EquipmentAccess,
} from "@/app/models/equipment/equipment";
import { ErrorMessage } from "@/components/ErrorMessage";
import { EquipmentDetailDialogs } from "@/components/equipment/EquipmentDetailDialogs";
import { EquipmentPhotos } from "@/components/equipment/EquipmentPhotos";
import { EquipmentUsageHistory } from "@/components/equipment/EquipmentUsageHistory";
import { InventoryPickerDialog } from "@/components/equipment/InventoryPickerDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useEquipmentBooking } from "@/hooks/use-equipment-booking";
import {
  useEquipmentAvailability,
  useEquipmentDetails,
} from "@/hooks/use-equipment-details";
import { backLabelFor, goBack, readFrom } from "@/lib/backLink";
import { pluralize } from "@/lib/bookingPresentation";
import { equipmentApi } from "@/lib/equipmentApi";
import {
  equipmentAccessNames as accessNames,
  equipmentCategoryNames as categoryNames,
} from "@/lib/equipmentPresentation";
import { getEquipmentRecommendations } from "@/lib/equipmentRecommendations";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn, randomId } from "@/lib/utils";

const equipmentMarkdownComponents: Components = {
  img: ({ alt, ...props }) => (
    // biome-ignore lint/performance/noImgElement: Markdown images can use arbitrary remote hosts that Next Image cannot preconfigure.
    <img
      {...props}
      alt={alt ?? ""}
      className="my-4 h-auto max-w-full rounded-md"
      loading="lazy"
    />
  ),
  table: ({ children }) => (
    <div className="my-4 max-w-full overflow-x-auto">
      <table className="w-full border-collapse">{children}</table>
    </div>
  ),
};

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
  const isAdmin = user?.role === "Admin";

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
    date,
    setDate,
    appliedDate,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    rangeLoading,
    rangeError,
    setRangeError,
    rangeAvailableItems,
    setRangeAvailableItems,
    showDatePicker,
    setShowDatePicker,
    handleConfirmDates,
    handleClearRange,
  } = useEquipmentAvailability(modelId);

  const [togglingItemId, setTogglingItemId] = useState<number | null>(null);

  const isRangeMode = rangeAvailableItems !== null;

  const itemsToRender = useMemo(() => {
    return [...(isRangeMode ? (rangeAvailableItems ?? []) : items)].sort(
      compareInventoryItems,
    );
  }, [isRangeMode, rangeAvailableItems, items]);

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
    if (!appliedDate?.from || !appliedDate?.to) return "Выберите период";
    return `${format(appliedDate.from, "d MMM", { locale: ru })} → ${format(appliedDate.to, "d MMM", { locale: ru })}`;
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-background px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
        <div className="max-w-7xl mx-auto flex items-center justify-center h-96">
          <p className="text-muted-foreground">Загрузка...</p>
        </div>
      </main>
    );
  }

  if (error || !model) {
    return (
      <main className="min-h-screen bg-background px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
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
    <main className="min-h-screen bg-background px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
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

            <div className="bg-card border border-border rounded-xl p-6">
              <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary px-2.5 py-1 rounded-md text-xs font-semibold mb-3">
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
                <div className="mt-5 break-words text-muted-foreground [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:italic [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:my-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_hr]:my-5 [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:p-2 [&_th]:text-left [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6">
                  <ReactMarkdown
                    components={equipmentMarkdownComponents}
                    remarkPlugins={[remarkGfm, remarkBreaks]}
                    skipHtml
                  >
                    {model.description}
                  </ReactMarkdown>
                </div>
              )}
            </div>

            <div className="bg-card border border-border rounded-xl p-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-primary" />
                Проверка доступности
              </h2>

              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setShowDatePicker(true)}
                  className="w-full flex items-center px-5 py-4 pr-16 bg-gradient-to-r from-primary/10 to-primary/5 hover:from-primary/15 hover:to-primary/10 border border-primary/20 rounded-xl transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <CalendarIcon className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs text-muted-foreground font-medium">
                        Выбранный период
                      </div>
                      <div className="text-sm font-semibold">
                        {formatDateRange()}
                      </div>
                    </div>
                  </div>
                </button>
                {(date || isRangeMode) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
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
                  <X className="w-4 h-4" />
                  {rangeError}
                </p>
              )}

              {isRangeMode && (
                <div className="mt-4 px-4 py-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                  <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    Найдено:{" "}
                    {pluralize(availableInRangeCount, {
                      one: "свободный экземпляр",
                      few: "свободных экземпляра",
                      many: "свободных экземпляров",
                    })}{" "}
                    в выбранный период
                  </p>
                </div>
              )}
            </div>

            {Object.keys(model.attributes).length > 0 && (
              <div className="bg-card border border-border rounded-xl p-6">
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
              <div className="bg-card border border-border rounded-xl p-4 sm:p-6">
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
                      const isAvailable = isRangeMode || item.available;
                      const isOperable = item.available;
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
                                isAvailable ? "bg-green-500" : "bg-red-500",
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
                                : "text-red-700 dark:text-red-300 sm:bg-red-100 sm:dark:bg-red-900/30",
                            )}
                          >
                            {isRangeMode
                              ? "Свободен в периоде"
                              : isOperable
                                ? "Исправен"
                                : "Неисправен"}
                          </span>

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
                                    ? "text-red-600 hover:text-red-700 hover:bg-green-100 dark:hover:bg-red-900/30"
                                    : "text-green-600 hover:text-green-700 hover:bg-red-100 dark:hover:bg-green-900/30",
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
            <div className="bg-card border border-border rounded-xl p-6">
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
                        className="h-full bg-green-500"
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
                        className="h-full bg-emerald-500"
                        style={{
                          width: `${items.length > 0 ? (availableInRangeCount / items.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-6">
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
              <div className="bg-card border border-border rounded-xl p-5">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <PackagePlus className="h-4 w-4 text-primary" />
                  Можно взять вместе
                </h3>

                <div className="divide-y divide-border">
                  {recommendations.map((recommended) => (
                    <div
                      key={recommended.id}
                      className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          router.push(`/equipment/${recommended.id}`)
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-medium">
                          {recommended.name}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {categoryNames[recommended.category]}
                        </div>
                      </button>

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
              <div className="bg-card border border-border rounded-xl p-5">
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
              className={cn(
                "w-full",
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

      {booking.pickerModel && (
        <InventoryPickerDialog
          key={booking.pickerModel.id}
          model={booking.pickerModel}
          onClose={booking.closePicker}
        />
      )}

      <EquipmentDetailDialogs
        model={model}
        isAdmin={isAdmin}
        showDatePicker={showDatePicker}
        setShowDatePicker={setShowDatePicker}
        date={date}
        setDate={setDate}
        startTime={startTime}
        setStartTime={setStartTime}
        endTime={endTime}
        setEndTime={setEndTime}
        rangeLoading={rangeLoading}
        rangeError={rangeError}
        setRangeError={setRangeError}
        onConfirmDates={() => void handleConfirmDates()}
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
    </main>
  );
}
