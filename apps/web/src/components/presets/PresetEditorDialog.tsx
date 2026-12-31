"use client";

import { Minus, Package, Plus, Search, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import type {
  EquipmentPresetDto,
  SaveEquipmentPresetInputDto,
} from "@/app/models/preset/preset";
import { ErrorMessage } from "@/components/ErrorMessage";
import { categoryIcons } from "@/components/equipment/categoryIcons";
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
import { type CatalogModel, equipmentApi } from "@/lib/equipmentApi";
import { equipmentCategoryNames as categoryNames } from "@/lib/equipmentPresentation";
import { presetApi } from "@/lib/presetApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

type DraftItem = {
  eqModelId: number;
  quantity: number;
};

type PresetEditorDialogProps = {
  open: boolean;
  mode: "studio" | "personal";
  preset?: EquipmentPresetDto | null;
  catalog?: CatalogModel[];
  onOpenChange: (open: boolean) => void;
  onSaved: (saved: EquipmentPresetDto) => void;
};

export function PresetEditorDialog({
  open,
  mode,
  preset,
  catalog: providedCatalog,
  onOpenChange,
  onSaved,
}: PresetEditorDialogProps) {
  const isEditing = Boolean(preset);
  const isStudio = mode === "studio";

  const [catalog, setCatalog] = useState<CatalogModel[]>(
    () => providedCatalog ?? [],
  );
  const [catalogLoading, setCatalogLoading] = useState(
    () => !providedCatalog || providedCatalog.length === 0,
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [name, setName] = useState(() => preset?.name ?? "");
  const [description, setDescription] = useState(
    () => preset?.description ?? "",
  );
  const [defaultReason, setDefaultReason] = useState(
    () => preset?.defaultReason ?? "",
  );
  const [sortOrderInput, setSortOrderInput] = useState(() =>
    String(preset?.sortOrder ?? 0),
  );
  const [items, setItems] = useState<DraftItem[]>(() =>
    preset
      ? preset.items.map((item) => ({
          eqModelId: item.eqModelId,
          quantity: item.quantity,
        }))
      : [],
  );
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(preset?.name ?? "");
    setDescription(preset?.description ?? "");
    setDefaultReason(preset?.defaultReason ?? "");
    setSortOrderInput(String(preset?.sortOrder ?? 0));
    setItems(
      preset
        ? preset.items.map((item) => ({
            eqModelId: item.eqModelId,
            quantity: item.quantity,
          }))
        : [],
    );
    setSearch("");
    setError(null);
  }, [open, preset]);

  useEffect(() => {
    if (providedCatalog && providedCatalog.length > 0) {
      setCatalog(providedCatalog);
      setCatalogLoading(false);
      setCatalogError(null);
      return;
    }
    if (!open) return;
    let active = true;
    setCatalogLoading(true);
    setCatalogError(null);
    void equipmentApi.get_catalog(false).then(
      (data) => {
        if (!active) return;
        setCatalog(data);
        setCatalogLoading(false);
      },
      (err: unknown) => {
        if (!active) return;
        setCatalogError(
          getErrorMessage(err, "Не удалось загрузить каталог оборудования"),
        );
        setCatalogLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [open, providedCatalog]);

  const modelById = useMemo(
    () => new Map(catalog.map((model) => [model.id, model])),
    [catalog],
  );
  const selectedIds = useMemo(
    () => new Set(items.map((item) => item.eqModelId)),
    [items],
  );

  const filteredModels = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("ru");
    return catalog
      .filter((model) => {
        if (selectedIds.has(model.id)) return false;
        if (!needle) return true;
        return (
          model.name.toLocaleLowerCase("ru").includes(needle) ||
          categoryNames[model.category].toLocaleLowerCase("ru").includes(needle)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }, [catalog, selectedIds, search]);

  function addModel(modelId: number) {
    setItems((current) => {
      if (current.some((item) => item.eqModelId === modelId)) return current;
      return [...current, { eqModelId: modelId, quantity: 1 }];
    });
    setError(null);
  }

  function updateQuantity(modelId: number, delta: number) {
    setItems((current) =>
      current.map((item) =>
        item.eqModelId === modelId
          ? {
              ...item,
              quantity: Math.max(1, Math.min(100, item.quantity + delta)),
            }
          : item,
      ),
    );
  }

  function removeModel(modelId: number) {
    setItems((current) => current.filter((item) => item.eqModelId !== modelId));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Название должно содержать не менее 2 символов.");
      return;
    }
    if (items.length === 0) {
      setError("Добавьте хотя бы одну модель оборудования.");
      return;
    }

    const parsedSort = Number.parseInt(sortOrderInput.trim(), 10);
    const input: SaveEquipmentPresetInputDto = {
      name: trimmedName,
      description: description.trim() || null,
      defaultReason: defaultReason.trim() || null,
      sortOrder: isStudio && Number.isFinite(parsedSort) ? parsedSort : 0,
      items,
    };

    setSaving(true);
    setError(null);
    try {
      let saved: EquipmentPresetDto;
      if (isStudio) {
        saved = preset
          ? await presetApi.update_studio(preset.id, input)
          : await presetApi.create_studio(input);
      } else {
        saved = preset
          ? await presetApi.update_my(preset.id, input)
          : await presetApi.create_my(input);
      }
      onSaved(saved);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Не удалось сохранить комплект"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border/60 px-5 py-4 text-left sm:px-6">
          <DialogTitle>
            {isEditing
              ? isStudio
                ? "Редактировать комплект студии"
                : "Редактировать шаблон"
              : isStudio
                ? "Новый комплект студии"
                : "Новый личный шаблон"}
          </DialogTitle>
          <DialogDescription>
            {isStudio
              ? "Комплект будет доступен всем пользователям в каталоге и корзине."
              : "Личный шаблон виден только вам и позволяет быстро собирать повторяющиеся съёмки."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            {error && <ErrorMessage message={error} />}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="preset-name">
                  Название <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="preset-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  placeholder={
                    isStudio
                      ? "Например: Интервью (2 камеры + звук)"
                      : "Например: Еженедельные новости"
                  }
                  disabled={saving}
                  required
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="preset-description">
                  Описание (необязательно)
                </Label>
                <Textarea
                  id="preset-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="Для каких съёмок подходит этот набор"
                  disabled={saving}
                />
              </div>

              <div
                className={
                  isStudio ? "space-y-1.5" : "space-y-1.5 sm:col-span-2"
                }
              >
                <Label htmlFor="preset-reason">
                  Причина по умолчанию (необязательно)
                </Label>
                <Input
                  id="preset-reason"
                  value={defaultReason}
                  onChange={(event) => setDefaultReason(event.target.value)}
                  maxLength={200}
                  placeholder="Подставится в форму бронирования"
                  disabled={saving}
                />
              </div>

              {isStudio && (
                <div className="space-y-1.5">
                  <Label htmlFor="preset-order">Порядок сортировки</Label>
                  <Input
                    id="preset-order"
                    type="number"
                    value={sortOrderInput}
                    onChange={(event) => setSortOrderInput(event.target.value)}
                    min={-1000}
                    max={1000}
                    disabled={saving}
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Состав ({items.length})</Label>
                <span className="text-xs text-muted-foreground">
                  Всего единиц:{" "}
                  {items.reduce((sum, item) => sum + item.quantity, 0)}
                </span>
              </div>

              {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Выберите модели оборудования из списка ниже
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {items.map((item) => {
                    const model = modelById.get(item.eqModelId);
                    const presetItemFallback = preset?.items.find(
                      (entry) => entry.eqModelId === item.eqModelId,
                    );
                    const displayName =
                      model?.name ??
                      presetItemFallback?.modelName ??
                      `Модель #${item.eqModelId}`;
                    const category =
                      model?.category ?? presetItemFallback?.modelCategory;
                    const maxItems =
                      model?.itemsCount ?? presetItemFallback?.itemsCount;
                    const Icon =
                      category !== undefined
                        ? (categoryIcons[category] ?? Package)
                        : Package;

                    return (
                      <li
                        key={item.eqModelId}
                        className="flex items-center gap-3 px-3 py-2.5"
                      >
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary/60 text-muted-foreground">
                          <Icon className="size-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">
                            {displayName}
                          </div>
                          {maxItems !== undefined && (
                            <div className="text-[11px] text-muted-foreground">
                              В каталоге: {maxItems} ед.
                              {item.quantity > maxItems && (
                                <span className="ml-1 text-amber-600 dark:text-amber-400">
                                  (больше доступных единиц)
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-7"
                            disabled={saving || item.quantity <= 1}
                            onClick={() => updateQuantity(item.eqModelId, -1)}
                            aria-label="Уменьшить количество"
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-7"
                            disabled={saving || item.quantity >= 100}
                            onClick={() => updateQuantity(item.eqModelId, 1)}
                            aria-label="Увеличить количество"
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-destructive"
                          disabled={saving}
                          onClick={() => removeModel(item.eqModelId)}
                          aria-label={`Удалить ${displayName}`}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="preset-model-search">Добавить оборудование</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="preset-model-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Поиск по названию или категории…"
                  className="pl-9"
                  disabled={saving}
                />
              </div>

              {catalogError && <ErrorMessage message={catalogError} />}

              <div className="max-h-48 overflow-y-auto rounded-xl border border-border">
                {catalogLoading ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Загрузка каталога…
                  </div>
                ) : filteredModels.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    {search.trim()
                      ? "Ничего не найдено"
                      : "Все модели уже добавлены"}
                  </div>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {filteredModels.slice(0, 40).map((model) => {
                      const Icon = categoryIcons[model.category] ?? Package;
                      return (
                        <li
                          key={model.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-secondary/40"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon className="size-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {model.name}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {categoryNames[model.category]} ·{" "}
                                {model.itemsCount} ед.
                              </div>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 shrink-0 px-2.5 text-xs"
                            disabled={saving}
                            onClick={() => addModel(model.id)}
                          >
                            <Plus className="size-3.5" />
                            Добавить
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t border-border/60 px-5 py-3.5 sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={saving || items.length === 0}>
              {saving
                ? "Сохранение…"
                : isEditing
                  ? "Сохранить изменения"
                  : isStudio
                    ? "Создать комплект"
                    : "Создать шаблон"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
