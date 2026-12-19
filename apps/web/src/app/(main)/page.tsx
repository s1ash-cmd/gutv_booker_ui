"use client";

import { Filter, Search, ShoppingCart, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type EqModelResponseDto,
  EquipmentAccess,
  type EquipmentCategory,
} from "@/app/models/equipment/equipment";
import { ErrorMessage } from "@/components/ErrorMessage";
import { CatalogDates } from "@/components/equipment/CatalogDates";
import { InventoryPickerDialog } from "@/components/equipment/InventoryPickerDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useCatalogAvailability } from "@/hooks/use-catalog-availability";
import { useEquipmentBooking } from "@/hooks/use-equipment-booking";
import { equipmentApi } from "@/lib/equipmentApi";
import {
  equipmentAccessNames as accessNames,
  equipmentCategoryNames as categoryNames,
} from "@/lib/equipmentPresentation";
import { canBookEquipment } from "@/lib/roles";

import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

function stripMarkdownPreview(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~>#]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function isNotFoundError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;

  return (
    message.includes("не найдено") ||
    message.includes("не найден") ||
    status === 404 ||
    message.includes("not found")
  );
}

function sortModelsByName(
  models: EqModelResponseDto[],
  sortOrder: "nameAsc" | "nameDesc",
) {
  return [...models].sort((left, right) => {
    const result = left.name.localeCompare(right.name, "ru", {
      sensitivity: "base",
    });

    return sortOrder === "nameAsc" ? result : -result;
  });
}

export default function HomePage() {
  const router = useRouter();
  const booking = useEquipmentBooking();
  const [models, setModels] = useState<EqModelResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"nameAsc" | "nameDesc">("nameAsc");
  const [onlyAvailableOverride, setOnlyAvailableOverride] = useState<
    boolean | null
  >(null);
  const requestIdRef = useRef(0);
  const { user, isAuth, isLoading: isAuthLoading } = useAuth();
  const {
    cart,
    cartDraft,
    updateCartDraft,
    editingBookingId,
    draftConflict,
    getTotalItems,
  } = useCart();
  const canUseBooking = canBookEquipment(user?.role);
  const [preview, setPreview] = useState({ startTime: "", endTime: "" });
  const [onlyFree, setOnlyFree] = useState(true);
  const period = canUseBooking ? cartDraft : preview;
  const { interval, counts, checking, retry } = useCatalogAvailability(
    period,
    user?.id,
    editingBookingId,
  );
  const filterFree = !!interval && onlyFree;
  const onlyAvailable =
    isAuth && canUseBooking ? (onlyAvailableOverride ?? true) : false;

  const loadModels = useCallback(
    async (query: string, requestId: number) => {
      try {
        setLoading(true);
        setError(null);
        let data: EqModelResponseDto[] = [];

        if (onlyAvailable && !query && selectedCategory === "all") {
          try {
            data = await equipmentApi.available_models_to_me();
          } catch (availabilityError: unknown) {
            if (!isNotFoundError(availabilityError)) {
              throw availabilityError;
            }
            data = [];
          }
        } else {
          const fetchBase = async () => {
            try {
              if (query) {
                return await equipmentApi.get_model_by_name(query);
              }
              if (selectedCategory !== "all") {
                return await equipmentApi.get_model_by_category(
                  parseInt(selectedCategory, 10) as EquipmentCategory,
                );
              }
              return await equipmentApi.get_model_summaries();
            } catch (apiError: unknown) {
              if (isNotFoundError(apiError)) return [];
              throw apiError;
            }
          };

          if (onlyAvailable) {
            const fetchAvailable = async () => {
              try {
                return await equipmentApi.available_models_to_me();
              } catch (availabilityError: unknown) {
                if (isNotFoundError(availabilityError)) return [];
                throw availabilityError;
              }
            };
            const [baseData, available] = await Promise.all([
              fetchBase(),
              fetchAvailable(),
            ]);
            const availableIds = new Set(available.map((item) => item.id));
            data = baseData.filter((item) => availableIds.has(item.id));
          } else {
            data = await fetchBase();
          }
        }

        if (query && selectedCategory !== "all") {
          const category = parseInt(selectedCategory, 10);
          data = data.filter((item) => item.category === category);
        }

        if (requestId === requestIdRef.current) {
          setModels(data);
        }
      } catch (err: unknown) {
        console.error("Ошибка загрузки оборудования:", err);
        if (requestId === requestIdRef.current) {
          setError(
            getErrorMessage(
              err,
              query
                ? "Ошибка при поиске. Попробуйте еще раз."
                : "Не удалось загрузить оборудование. Попробуйте позже.",
            ),
          );
          setModels([]);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [onlyAvailable, selectedCategory],
  );

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    const query = searchQuery.trim();
    const requestId = ++requestIdRef.current;
    const timer = window.setTimeout(
      () => void loadModels(query, requestId),
      query ? 500 : 0,
    );

    return () => window.clearTimeout(timer);
  }, [isAuthLoading, loadModels, searchQuery]);

  function clearFilters() {
    setSearchQuery("");
    setSelectedCategory("all");
    setOnlyAvailableOverride(false);
    setOnlyFree(false);
    setSortOrder("nameAsc");
    setError(null);
  }

  function getCartQuantity(modelId: number): number {
    return cart[modelId]?.selectedItemIds.length || 0;
  }

  const hasModelFilters =
    searchQuery || selectedCategory !== "all" || sortOrder !== "nameAsc";
  const hasActiveFilters = hasModelFilters || onlyAvailable || filterFree;
  const freeModels = useMemo(
    () => counts && models.filter((model) => counts.get(model.id)),
    [models, counts],
  );
  const sortedModels = useMemo(
    () => sortModelsByName(filterFree ? (freeModels ?? []) : models, sortOrder),
    [filterFree, freeModels, models, sortOrder],
  );
  const cartShortage =
    counts &&
    Object.values(cart).some(
      (item) => item.selectedItemIds.length > (counts.get(item.model.id) ?? 0),
    );

  return (
    <main className="bg-background px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-card/50 backdrop-blur border border-border rounded-xl p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_210px_190px]">
            <div className="relative min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Поиск оборудования..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <CatalogDates
              period={period}
              canBook={canUseBooking}
              disabled={isAuthLoading || booking.isBusy || !!draftConflict}
              onChange={(next) => {
                if (
                  next.startTime === period.startTime &&
                  next.endTime === period.endTime
                )
                  retry();
                else if (canUseBooking) updateCartDraft(next);
                else setPreview(next);
                setOnlyFree(true);
              }}
            />

            <Select
              value={selectedCategory}
              onValueChange={setSelectedCategory}
            >
              <SelectTrigger className="w-full">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Категория" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все категории</SelectItem>
                {Object.entries(categoryNames).map(([key, value]) => (
                  <SelectItem key={key} value={key}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sortOrder}
              onValueChange={(value) =>
                setSortOrder(value as "nameAsc" | "nameDesc")
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Сортировка" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nameAsc">По названию: А-Я</SelectItem>
                <SelectItem value="nameDesc">По названию: Я-А</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 empty:hidden mt-3">
            {interval && (
              <>
                <label
                  htmlFor="only-free"
                  className="flex items-center gap-2 text-xs sm:text-sm cursor-pointer"
                >
                  <Checkbox
                    id="only-free"
                    checked={onlyFree}
                    onCheckedChange={(value) => setOnlyFree(value === true)}
                  />
                  Только свободные
                </label>
                <output className="text-xs sm:text-sm text-muted-foreground">
                  {checking
                    ? "Проверяем наличие…"
                    : freeModels &&
                      !loading &&
                      !error &&
                      `Свободно ${freeModels.length} из ${models.length}`}
                </output>
              </>
            )}
            {isAuth && canUseBooking && (
              <Button
                aria-pressed={onlyAvailable}
                variant={onlyAvailable ? "default" : "outline"}
                onClick={() => setOnlyAvailableOverride(!onlyAvailable)}
                className="whitespace-nowrap"
              >
                Доступные мне
              </Button>
            )}

            {canUseBooking && getTotalItems() > 0 && (
              <Button
                onClick={() => router.push("/cart")}
                className="whitespace-nowrap"
              >
                <ShoppingCart className="w-4 h-4 mr-2" />
                Бронирование ({getTotalItems()})
              </Button>
            )}

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="icon"
                onClick={clearFilters}
                className="shrink-0"
                title="Сбросить фильтры, сохранив даты бронирования"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>

          {hasModelFilters && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border">
              {searchQuery && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs font-medium px-2 py-1 rounded">
                  Поиск: "{searchQuery}"
                </span>
              )}
              {selectedCategory !== "all" && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs font-medium px-2 py-1 rounded">
                  {
                    categoryNames[
                      parseInt(selectedCategory, 10) as EquipmentCategory
                    ]
                  }
                </span>
              )}
              {sortOrder !== "nameAsc" && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs font-medium px-2 py-1 rounded">
                  По названию: Я-А
                </span>
              )}
            </div>
          )}
        </div>

        {draftConflict && (
          <Link className="block text-sm underline" href="/cart">
            Уточните изменения в корзине, чтобы выбрать даты.
          </Link>
        )}
        {cartShortage && (
          <p
            aria-live="polite"
            className="text-sm text-amber-800 dark:text-amber-300"
          >
            На эти даты не хватает техники для вашей брони.{" "}
            <Link href="/cart" className="underline">
              Проверить корзину
            </Link>
          </p>
        )}
        {counts === null && (
          <ErrorMessage
            message="Не удалось проверить наличие на выбранные даты."
            onRetry={retry}
          />
        )}

        {error && (
          <ErrorMessage
            message={error}
            onRetry={() => {
              setError(null);
              const requestId = ++requestIdRef.current;
              void loadModels(searchQuery.trim(), requestId);
            }}
          />
        )}

        {loading || (filterFree && checking) ? (
          <div className="text-center py-12">
            <div className="inline-flex items-center gap-2 text-muted-foreground">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <p>Загрузка...</p>
            </div>
          </div>
        ) : error || (filterFree && !counts) ? null : models.length > 0 &&
          !sortedModels.length ? (
          <div className="space-y-3 rounded-xl border px-4 py-12 text-center">
            <h3 className="font-semibold">
              На эти даты нет свободной техники по вашему запросу
            </h3>
            <p className="text-sm text-muted-foreground">
              Измените даты съёмки или посмотрите занятые модели.
            </p>
            <Button variant="outline" onClick={() => setOnlyFree(false)}>
              Показать занятые модели
            </Button>
          </div>
        ) : models.length === 0 ? (
          <div className="text-center py-12 bg-card/30 border border-border/50 rounded-xl">
            <div className="max-w-md mx-auto px-4">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                <Search className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {hasActiveFilters
                  ? "Ничего не найдено"
                  : "Оборудование отсутствует"}
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {hasActiveFilters
                  ? "Попробуйте изменить параметры поиска или фильтры"
                  : "В данный момент в базе нет оборудования"}
              </p>
              {hasActiveFilters && (
                <Button variant="outline" onClick={clearFilters}>
                  Сбросить фильтры
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {sortedModels.map((model) => {
              const quantity = getCartQuantity(model.id);
              const free = counts ? (counts.get(model.id) ?? 0) : undefined;
              const unavailable = free === 0 && !quantity;

              return (
                <div
                  key={model.id}
                  className="relative backdrop-blur-sm bg-card/70 border border-border/50 rounded-2xl p-3 sm:p-5 overflow-hidden hover:bg-card/90 transition-all group flex flex-col"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-primary/20 to-transparent rounded-full blur-3xl group-hover:scale-150 transition-transform duration-500"></div>

                  <Link
                    href={`/equipment/${model.id}`}
                    className="relative flex flex-col flex-1 cursor-pointer"
                  >
                    <div className="mb-3 sm:mb-4">
                      <div className="text-[10px] sm:text-xs text-muted-foreground mb-1 uppercase tracking-wider">
                        {categoryNames[model.category]}
                      </div>
                      <h2 className="text-base sm:text-xl lg:text-2xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                        {model.name}
                      </h2>
                    </div>

                    {model.description && (
                      <p className="mb-3 line-clamp-3 whitespace-pre-line break-words text-xs leading-relaxed text-muted-foreground sm:mb-4 sm:text-sm">
                        {stripMarkdownPreview(model.description)}
                      </p>
                    )}

                    {Object.keys(model.attributes).length > 0 && (
                      <div className="space-y-2 mb-4">
                        {Object.entries(model.attributes)
                          .slice(0, 3)
                          .map(([key, value]) => (
                            <div
                              key={key}
                              className="flex items-center justify-between gap-2 bg-secondary/30 backdrop-blur rounded-lg px-2 sm:px-3 py-2"
                            >
                              <span className="min-w-0 truncate text-[10px] sm:text-xs text-muted-foreground font-medium">
                                {key}
                              </span>
                              <span className="min-w-0 truncate text-[10px] sm:text-xs text-foreground font-semibold">
                                {String(value)}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-xs mt-auto pt-3 border-t border-border/30">
                      <div
                        className={`w-2 h-2 rounded-full ${
                          model.access === EquipmentAccess.User
                            ? "bg-green-500"
                            : model.access === EquipmentAccess.Osnova
                              ? "bg-yellow-500"
                              : "bg-red-500"
                        } shadow-lg`}
                      ></div>
                      <span className="text-muted-foreground">
                        <span className="text-foreground font-medium">
                          {accessNames[model.access]}
                        </span>
                      </span>
                    </div>
                  </Link>

                  <div className="relative mt-3">
                    {free !== undefined && (
                      <p
                        className={cn(
                          "mb-2 text-xs sm:text-sm font-medium",
                          free
                            ? "text-[var(--success)]"
                            : "text-muted-foreground",
                        )}
                      >
                        {free
                          ? `Свободно ${free} шт.`
                          : "Нет свободных экземпляров"}
                      </p>
                    )}
                    <Button
                      onClick={() => void booking.select(model)}
                      disabled={
                        booking.isBusy || unavailable || (checking && !quantity)
                      }
                      variant={quantity > 0 ? "outline" : "default"}
                      className={cn(
                        "w-full h-10",
                        booking.isRemoval(model.id) &&
                          "text-destructive hover:bg-destructive/10 hover:text-destructive",
                      )}
                      size="sm"
                    >
                      {booking.isRemoval(model.id) && (
                        <Trash2
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {unavailable ? "Занято" : booking.getLabel(model.id)}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {booking.pickerModel && (
        <InventoryPickerDialog
          key={booking.pickerModel.id}
          model={booking.pickerModel}
          onClose={booking.closePicker}
        />
      )}
    </main>
  );
}
