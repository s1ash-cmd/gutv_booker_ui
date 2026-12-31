"use client";

import { Filter, Search, ShoppingCart, Trash2, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Fragment,
  memo,
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  EquipmentAccess,
  type EquipmentCategory,
} from "@/app/models/equipment/equipment";
import type { EquipmentPresetDto } from "@/app/models/preset/preset";
import { ErrorMessage } from "@/components/ErrorMessage";
import { CatalogDates } from "@/components/equipment/CatalogDates";
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { PresetsSection } from "@/components/presets/PresetsSection";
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
import { useHoverPrefetch } from "@/hooks/use-hover-prefetch";
import { type CatalogModel, equipmentApi } from "@/lib/equipmentApi";
import {
  equipmentAccessNames as accessNames,
  equipmentCategoryNames as categoryNames,
} from "@/lib/equipmentPresentation";
import {
  type MarkdownPreviewLine,
  type MarkdownPreviewToken,
  parseMarkdownPreview,
} from "@/lib/markdownPreview";
import { presetApi } from "@/lib/presetApi";
import { canBookEquipment } from "@/lib/roles";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const InventoryPickerDialog = dynamic(
  () =>
    import("@/components/equipment/InventoryPickerDialog").then(
      (mod) => mod.InventoryPickerDialog,
    ),
  { ssr: false },
);

const ruNameCollator = new Intl.Collator("ru", { sensitivity: "base" });

function renderPreviewTokens(
  tokens: MarkdownPreviewToken[],
  keyPrefix: string,
): ReactNode[] {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (token.type) {
      case "text":
        return token.value;
      case "code":
        return (
          <code
            key={key}
            className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]"
          >
            {token.value}
          </code>
        );
      case "strong":
        return (
          <strong key={key} className="font-semibold text-foreground/90">
            {renderPreviewTokens(token.children, key)}
          </strong>
        );
      case "em":
        return (
          <em key={key} className="italic">
            {renderPreviewTokens(token.children, key)}
          </em>
        );
      case "del":
        return (
          <del key={key} className="line-through">
            {renderPreviewTokens(token.children, key)}
          </del>
        );
      default:
        return null;
    }
  });
}

type IndexedCatalogEntry = {
  model: CatalogModel;
  nameLower: string;
  descriptionLines: MarkdownPreviewLine[];
  topAttributes: ReadonlyArray<readonly [string, string]>;
};

const CatalogModelCard = memo(function CatalogModelCard({
  index,
  entry,
  free,
  quantity,
  label,
  isRemoval,
  disabled,
  unavailable,
  onSelect,
}: {
  index: number;
  entry: IndexedCatalogEntry;
  free: number | undefined;
  quantity: number;
  label: string;
  isRemoval: boolean;
  disabled: boolean;
  unavailable: boolean;
  onSelect: (model: CatalogModel) => void;
}) {
  const { model, descriptionLines, topAttributes } = entry;
  const prefetchHandlers = useHoverPrefetch(() =>
    equipmentApi.prefetch_details(model.id),
  );

  return (
    <div
      style={staggerStyle(index)}
      className="design-stagger-item relative bg-card/85 border border-border/50 rounded-2xl p-3 sm:p-5 overflow-hidden hover:bg-card hover:-translate-y-0.5 hover:border-border hover:shadow-[var(--surface-shadow-hover)] transition-[translate,transform,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 group flex flex-col [content-visibility:auto] [contain-intrinsic-size:auto_320px]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_9%,transparent)_0%,transparent_72%)] opacity-75 transition-opacity duration-300 group-hover:opacity-100"
      />

      <Link
        href={`/equipment/${model.id}`}
        prefetch={false}
        {...prefetchHandlers}
        className="relative flex flex-col flex-1 cursor-pointer"
      >
        <div className="mb-3 sm:mb-4">
          <div className="text-[10px] sm:text-xs text-muted-foreground mb-1 uppercase tracking-wider">
            {categoryNames[model.category]}
          </div>
          <h2 className="text-base sm:text-xl lg:text-2xl font-bold text-foreground">
            {model.name}
          </h2>
        </div>

        {descriptionLines.length > 0 && (
          <p className="mb-3 line-clamp-3 break-words text-xs leading-relaxed text-muted-foreground sm:mb-4 sm:text-sm">
            {descriptionLines.map((line, lineIndex) => (
              <Fragment key={`${model.id}-line-${lineIndex}`}>
                {lineIndex > 0 && <br />}
                {renderPreviewTokens(line, `${model.id}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        )}

        {topAttributes.length > 0 && (
          <div className="space-y-2 mb-4">
            {topAttributes.map(([key, value]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 bg-secondary/45 rounded-lg px-2 sm:px-3 py-2"
              >
                <span className="min-w-0 truncate text-[10px] sm:text-xs text-muted-foreground font-medium">
                  {key}
                </span>
                <span className="min-w-0 truncate text-[10px] sm:text-xs text-foreground font-semibold">
                  {value}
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
            }`}
          />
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
              free ? "text-[var(--success)]" : "text-muted-foreground",
            )}
          >
            {free ? `Свободно ${free} шт.` : "Нет свободных экземпляров"}
          </p>
        )}
        <Button
          onClick={() => onSelect(model)}
          disabled={disabled}
          variant={quantity > 0 ? "outline" : "default"}
          className={cn(
            "w-full h-10",
            isRemoval &&
              "text-destructive hover:bg-destructive/10 hover:text-destructive",
          )}
          size="sm"
        >
          {isRemoval && (
            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
          )}
          {unavailable ? "Занято" : label}
        </Button>
      </div>
    </div>
  );
});

export default function HomePage() {
  const router = useRouter();
  const [catalog, setCatalog] = useState<CatalogModel[]>([]);
  const booking = useEquipmentBooking(catalog);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"nameAsc" | "nameDesc">("nameAsc");
  const [onlyAvailableOverride, setOnlyAvailableOverride] = useState<
    boolean | null
  >(null);
  const [reload, setReload] = useState(0);
  const [presets, setPresets] = useState<EquipmentPresetDto[]>([]);
  const [presetReload, setPresetReload] = useState(0);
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

  // Fetch as soon as identity is known (from JWT or anonymous finish) so catalog loads in parallel with get_me.
  const canFetchCatalog = !isAuthLoading || isAuth;

  // The endpoint returns the full catalog for this access scope. Search and category are local.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch on retry or a change of account or role.
  useEffect(() => {
    if (!canFetchCatalog) return;
    let active = true;
    const force = reload > 0;
    const cached = !force ? equipmentApi.peek_catalog(onlyAvailable) : null;
    if (cached) {
      setCatalog(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    if (cached?.fresh) {
      return () => {
        active = false;
      };
    }
    equipmentApi.get_catalog(onlyAvailable, { force }).then(
      (data) => {
        if (!active) return;
        setCatalog(data);
        setLoading(false);
      },
      (err: unknown) => {
        if (!active) return;
        if (!cached) {
          setCatalog([]);
          setError(
            getErrorMessage(
              err,
              "Не удалось загрузить оборудование. Попробуйте позже.",
            ),
          );
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [canFetchCatalog, onlyAvailable, user?.id, user?.role, reload]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch on reload or user identity change.
  useEffect(() => {
    if (!canFetchCatalog) return;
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
      () => {
        // Presets are secondary to the catalog and should not block browsing.
      },
    );
    return () => {
      active = false;
    };
  }, [canFetchCatalog, user?.id, user?.role, presetReload]);

  const indexedCatalog = useMemo<IndexedCatalogEntry[]>(() => {
    return [...catalog]
      .sort((left, right) => ruNameCollator.compare(left.name, right.name))
      .map((model) => ({
        model,
        nameLower: model.name.toLowerCase(),
        descriptionLines: model.description
          ? parseMarkdownPreview(model.description)
          : [],
        topAttributes: Object.entries(model.attributes)
          .slice(0, 3)
          .map(([key, value]) => [key, String(value)] as const),
      }));
  }, [catalog]);

  const filteredEntries = useMemo(() => {
    const needle = deferredSearchQuery.trim().toLowerCase();
    const categoryNumber =
      selectedCategory === "all" ? null : Number(selectedCategory);
    if (categoryNumber === null && !needle) return indexedCatalog;
    return indexedCatalog.filter(
      (entry) =>
        (categoryNumber === null || entry.model.category === categoryNumber) &&
        (!needle || entry.nameLower.includes(needle)),
    );
  }, [indexedCatalog, deferredSearchQuery, selectedCategory]);

  function clearFilters() {
    setSearchQuery("");
    setSelectedCategory("all");
    setOnlyAvailableOverride(false);
    setOnlyFree(false);
    setSortOrder("nameAsc");
  }

  const hasModelFilters =
    searchQuery || selectedCategory !== "all" || sortOrder !== "nameAsc";
  const hasActiveFilters = hasModelFilters || onlyAvailable || filterFree;
  const freeEntries = useMemo(
    () =>
      counts && filteredEntries.filter((entry) => counts.get(entry.model.id)),
    [filteredEntries, counts],
  );
  const sortedEntries = useMemo(() => {
    const source = filterFree ? (freeEntries ?? []) : filteredEntries;
    return sortOrder === "nameAsc" ? source : [...source].reverse();
  }, [filterFree, freeEntries, filteredEntries, sortOrder]);
  const cartShortage = useMemo(
    () =>
      counts &&
      Object.values(cart).some(
        (item) =>
          item.selectedItemIds.length > (counts.get(item.model.id) ?? 0),
      ),
    [counts, cart],
  );

  const selectRef = useRef(booking.select);
  selectRef.current = booking.select;
  const handleSelectModel = useCallback((model: CatalogModel) => {
    void selectRef.current(model);
  }, []);
  const totalCartItems = getTotalItems();

  return (
    <main className="bg-background px-4 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-card/85 border border-border rounded-xl p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_210px_190px]">
            <div className="relative min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                aria-label="Поиск оборудования"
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
                    : freeEntries &&
                      !loading &&
                      !error &&
                      `Свободно ${freeEntries.length} из ${filteredEntries.length}`}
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

            {canUseBooking && totalCartItems > 0 && (
              <Button
                onClick={() => router.push("/cart")}
                className="whitespace-nowrap"
              >
                <ShoppingCart className="w-4 h-4 mr-2" />
                <span>
                  Бронирование{" "}
                  <span
                    key={totalCartItems}
                    className="design-count-pop inline-block"
                  >
                    ({totalCartItems})
                  </span>
                </span>
              </Button>
            )}

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="icon"
                onClick={clearFilters}
                className="shrink-0"
                title="Сбросить фильтры, сохранив даты бронирования"
                aria-label="Сбросить фильтры"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>

          {hasModelFilters && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border">
              {searchQuery && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary-text text-xs font-medium px-2 py-1 rounded">
                  Поиск: "{searchQuery}"
                </span>
              )}
              {selectedCategory !== "all" && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary-text text-xs font-medium px-2 py-1 rounded">
                  {
                    categoryNames[
                      parseInt(selectedCategory, 10) as EquipmentCategory
                    ]
                  }
                </span>
              )}
              {sortOrder !== "nameAsc" && (
                <span className="inline-flex items-center gap-1 bg-primary/10 text-primary-text text-xs font-medium px-2 py-1 rounded">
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
            onRetry={() => setReload((value) => value + 1)}
          />
        )}

        {presets.length > 0 && !hasModelFilters && (
          <PresetsSection
            presets={presets}
            catalog={catalog}
            availabilityCounts={counts ?? null}
            period={period}
            onPresetsChanged={() => setPresetReload((value) => value + 1)}
          />
        )}

        {loading || (filterFree && checking) ? (
          <div className="text-center py-12">
            <div className="inline-flex items-center gap-2 text-muted-foreground">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <p>Загрузка...</p>
            </div>
          </div>
        ) : error || (filterFree && !counts) ? null : filteredEntries.length >
            0 && !sortedEntries.length ? (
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
        ) : filteredEntries.length === 0 ? (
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
            {sortedEntries.map((entry, index) => {
              const modelId = entry.model.id;
              const quantity = cart[modelId]?.selectedItemIds.length || 0;
              const free = counts ? (counts.get(modelId) ?? 0) : undefined;
              const unavailable = free === 0 && !quantity;

              return (
                <CatalogModelCard
                  key={modelId}
                  index={index}
                  entry={entry}
                  free={free}
                  quantity={quantity}
                  label={booking.getLabel(modelId)}
                  isRemoval={booking.isRemoval(modelId)}
                  disabled={
                    booking.isBusy || unavailable || (checking && !quantity)
                  }
                  unavailable={unavailable}
                  onSelect={handleSelectModel}
                />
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
