"use client";

import {
  Layers,
  Package,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import type { EquipmentPresetDto } from "@/app/models/preset/preset";
import { AdminOnly } from "@/components/AdminOnly";
import { ErrorMessage } from "@/components/ErrorMessage";
import { categoryIcons } from "@/components/equipment/categoryIcons";
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pluralize, unitForms } from "@/lib/bookingPresentation";
import { presetApi } from "@/lib/presetApi";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const PresetEditorDialog = dynamic(
  () =>
    import("@/components/presets/PresetEditorDialog").then(
      (mod) => mod.PresetEditorDialog,
    ),
  { ssr: false },
);

const PresetApplyDialog = dynamic(
  () =>
    import("@/components/presets/PresetApplyDialog").then(
      (mod) => mod.PresetApplyDialog,
    ),
  { ssr: false },
);

export default function AdminPresetsPage() {
  return (
    <AdminOnly>
      <AdminPresetsContent />
    </AdminOnly>
  );
}

function AdminPresetsContent() {
  const [presets, setPresets] = useState<EquipmentPresetDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    preset: EquipmentPresetDto | null;
  }>({ open: false, preset: null });
  const [previewPreset, setPreviewPreset] = useState<EquipmentPresetDto | null>(
    null,
  );
  const [deletingPreset, setDeletingPreset] =
    useState<EquipmentPresetDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const requestIdRef = useRef(0);

  const loadPresets = useCallback(async (force = false) => {
    const id = ++requestIdRef.current;
    const cached = !force ? presetApi.peek_list() : null;
    if (cached) {
      setPresets(cached.data.filter((item) => item.isStudio));
      setLoading(false);
      if (cached.fresh) {
        setRefreshing(false);
        return;
      }
      setRefreshing(true);
    } else if (force) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await presetApi.list({ force });
      if (id === requestIdRef.current) {
        setPresets(data.filter((item) => item.isStudio));
      }
    } catch (err: unknown) {
      if (id === requestIdRef.current && !cached) {
        setError(getErrorMessage(err, "Не удалось загрузить комплекты студии"));
      }
    } finally {
      if (id === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPresets(false);
    return () => {
      requestIdRef.current++;
    };
  }, [loadPresets]);

  async function confirmDelete() {
    if (!deletingPreset || deleting) return;
    setDeleting(true);
    try {
      await presetApi.delete_studio(deletingPreset.id);
      toast.success(`Комплект «${deletingPreset.name}» удалён`);
      setDeletingPreset(null);
      await loadPresets(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Не удалось удалить комплект"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="p-4 pb-8 md:p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card/60 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="design-headline-reveal text-2xl font-bold tracking-tight md:text-3xl">
              Комплекты студии
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Готовые наборы техники для типовых съёмок — видны всем
              пользователям в каталоге и корзине.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || refreshing}
              onClick={() => void loadPresets(true)}
            >
              <RefreshCw
                className={cn("mr-1.5 size-4", refreshing && "animate-spin")}
              />
              Обновить
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setEditorState({ open: true, preset: null })}
            >
              <Plus className="mr-1.5 size-4" />
              Новый комплект
            </Button>
          </div>
        </div>

        {error && (
          <ErrorMessage
            message={error}
            onRetry={() => void loadPresets(true)}
          />
        )}

        {loading && presets.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Загрузка комплектов…
          </div>
        ) : !error && presets.length === 0 ? (
          <div className="design-stagger-item rounded-2xl border border-dashed border-border bg-card/30 px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-muted">
              <Layers className="size-7 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold">Комплектов пока нет</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              Создайте типовые наборы (например, «Интервью», «Репортаж» или
              «Подкаст»), чтобы участники собирали технику в пару кликов.
            </p>
            <Button
              type="button"
              className="mt-5"
              onClick={() => setEditorState({ open: true, preset: null })}
            >
              <Plus className="mr-1.5 size-4" />
              Создать первый комплект
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {presets.map((preset, index) => {
              const totalUnits = preset.items.reduce(
                (sum, item) => sum + item.quantity,
                0,
              );
              return (
                <article
                  key={preset.id}
                  style={staggerStyle(index)}
                  className="design-stagger-item flex flex-col rounded-2xl border border-border bg-card/80 p-5"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold leading-snug">
                          {preset.name}
                        </h2>
                        <Badge variant="secondary" className="text-[11px]">
                          {pluralize(totalUnits, unitForms)}
                        </Badge>
                      </div>
                      {preset.description && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {preset.description}
                        </p>
                      )}
                      {preset.defaultReason && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Причина по умолчанию:{" "}
                          <span className="font-medium text-foreground">
                            {preset.defaultReason}
                          </span>
                        </p>
                      )}
                    </div>

                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      #{preset.sortOrder}
                    </span>
                  </div>

                  <ul className="mt-3 divide-y divide-border/60 rounded-xl border border-border/60 bg-background/50">
                    {preset.items.map((item) => {
                      const Icon = categoryIcons[item.modelCategory] ?? Package;
                      return (
                        <li
                          key={item.eqModelId}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate font-medium">
                              {item.modelName}
                            </span>
                          </div>
                          <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-semibold tabular-nums">
                            ×{item.quantity}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewPreset(preset)}
                    >
                      <Play className="mr-1.5 size-3.5" />
                      Проверить
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditorState({ open: true, preset })}
                    >
                      <Pencil className="mr-1.5 size-3.5" />
                      Изменить
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setDeletingPreset(preset)}
                    >
                      <Trash2 className="mr-1.5 size-3.5" />
                      Удалить
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {editorState.open && (
        <PresetEditorDialog
          open={editorState.open}
          mode="studio"
          preset={editorState.preset}
          onOpenChange={(open) =>
            setEditorState((current) => ({ ...current, open }))
          }
          onSaved={(saved) => {
            toast.success(
              editorState.preset
                ? `Комплект «${saved.name}» обновлён`
                : `Комплект «${saved.name}» создан`,
            );
            void loadPresets(true);
          }}
        />
      )}

      {previewPreset && (
        <PresetApplyDialog
          key={previewPreset.id}
          preset={previewPreset}
          onClose={() => setPreviewPreset(null)}
        />
      )}

      <Dialog
        open={deletingPreset !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingPreset(null);
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Удалить комплект студии?</DialogTitle>
            <DialogDescription>
              Комплект «{deletingPreset?.name}» исчезнет из каталога и корзины
              для всех пользователей.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeletingPreset(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting ? "Удаление…" : "Удалить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
