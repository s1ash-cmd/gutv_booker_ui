"use client";

import {
  Bookmark,
  Layers,
  Pencil,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import type { EquipmentPresetDto } from "@/app/models/preset/preset";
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
import { useAuth } from "@/contexts/AuthContext";
import type { BookingPeriod } from "@/lib/bookingPeriod";
import { pluralize, unitForms } from "@/lib/bookingPresentation";
import type { CatalogModel } from "@/lib/equipmentApi";
import { presetApi } from "@/lib/presetApi";
import { evaluatePresetAvailability } from "@/lib/presetSelection";
import { canBookEquipment, isAdminRole } from "@/lib/roles";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn } from "@/lib/utils";

const PresetApplyDialog = dynamic(
  () =>
    import("@/components/presets/PresetApplyDialog").then(
      (mod) => mod.PresetApplyDialog,
    ),
  { ssr: false },
);

const PresetEditorDialog = dynamic(
  () =>
    import("@/components/presets/PresetEditorDialog").then(
      (mod) => mod.PresetEditorDialog,
    ),
  { ssr: false },
);

type PresetsSectionProps = {
  presets: EquipmentPresetDto[];
  catalog?: CatalogModel[];
  availabilityCounts?: Map<number, number> | null;
  period?: BookingPeriod;
  navigateToCart?: boolean;
  onApplied?: () => void;
  onPresetsChanged: () => void;
};

export function PresetsSection({
  presets,
  catalog,
  availabilityCounts,
  period,
  navigateToCart = true,
  onApplied,
  onPresetsChanged,
}: PresetsSectionProps) {
  const router = useRouter();
  const { user, isAuth } = useAuth();
  const isAdmin = isAdminRole(user?.role);
  const canBook = canBookEquipment(user?.role);

  const [tab, setTab] = useState<"all" | "studio" | "personal">("all");
  const [applyingPreset, setApplyingPreset] =
    useState<EquipmentPresetDto | null>(null);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    preset: EquipmentPresetDto | null;
  }>({ open: false, preset: null });
  const [deletingPreset, setDeletingPreset] =
    useState<EquipmentPresetDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const studioCount = useMemo(
    () => presets.filter((preset) => preset.isStudio).length,
    [presets],
  );
  const personalCount = presets.length - studioCount;

  const effectiveTab =
    tab === "studio" && studioCount === 0
      ? "all"
      : tab === "personal" && personalCount === 0
        ? "all"
        : tab;

  const visiblePresets = useMemo(() => {
    if (effectiveTab === "studio")
      return presets.filter((preset) => preset.isStudio);
    if (effectiveTab === "personal")
      return presets.filter((preset) => !preset.isStudio);
    return presets;
  }, [presets, effectiveTab]);

  if (presets.length === 0) return null;

  function handleSelectPreset(preset: EquipmentPresetDto) {
    if (!isAuth || !user) {
      const currentPath =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "/";
      router.push(
        currentPath && currentPath !== "/"
          ? `/login?next=${encodeURIComponent(currentPath)}`
          : "/login",
      );
      return;
    }
    if (!canBook) {
      toast.error("Бронирование недоступно для вашего аккаунта");
      return;
    }
    setApplyingPreset(preset);
  }

  async function confirmDelete() {
    if (!deletingPreset || deleting) return;
    setDeleting(true);
    try {
      await presetApi.delete_my(deletingPreset.id);
      toast.success(`Шаблон «${deletingPreset.name}» удалён`);
      setDeletingPreset(null);
      onPresetsChanged();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Не удалось удалить шаблон"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
            <Layers className="size-4 text-primary" aria-hidden="true" />
            Комплекты и шаблоны
          </h2>
          {studioCount > 0 && personalCount > 0 && (
            <div className="inline-flex rounded-lg border border-border bg-card/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab("all")}
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition-colors",
                  effectiveTab === "all"
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Все ({presets.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("studio")}
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition-colors",
                  effectiveTab === "studio"
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Студийные ({studioCount})
              </button>
              <button
                type="button"
                onClick={() => setTab("personal")}
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition-colors",
                  effectiveTab === "personal"
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Мои ({personalCount})
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isAuth && canBook && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              onClick={() => setEditorState({ open: true, preset: null })}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Новый шаблон
            </Button>
          )}
          {isAdmin && (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Link href="/dashboard/presets">
                <Settings2 className="size-3.5" aria-hidden="true" />
                Управление
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visiblePresets.map((preset, index) => {
          const totalUnits = preset.items.reduce(
            (sum, item) => sum + item.quantity,
            0,
          );
          const previewItems = preset.items.slice(0, 3);
          const restCount = preset.items.length - previewItems.length;
          const availability = availabilityCounts
            ? evaluatePresetAvailability(preset, availabilityCounts)
            : null;

          return (
            <article
              key={preset.id}
              style={staggerStyle(index)}
              className="design-stagger-item flex flex-col rounded-2xl border border-border/60 bg-card/85 p-4 transition-[border-color,background-color,box-shadow] duration-200 hover:border-border hover:bg-card hover:shadow-xs"
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <Badge
                  variant={preset.isStudio ? "default" : "secondary"}
                  className="gap-1 text-[10px]"
                >
                  {preset.isStudio ? (
                    <Layers className="size-3" aria-hidden="true" />
                  ) : (
                    <Bookmark className="size-3" aria-hidden="true" />
                  )}
                  {preset.isStudio ? "Комплект студии" : "Мой шаблон"}
                </Badge>

                <div className="flex items-center gap-0.5">
                  <span className="mr-1 text-xs text-muted-foreground tabular-nums">
                    {pluralize(totalUnits, unitForms)}
                  </span>
                  {!preset.isStudio && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        aria-label={`Редактировать шаблон «${preset.name}»`}
                        onClick={() => setEditorState({ open: true, preset })}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        aria-label={`Удалить шаблон «${preset.name}»`}
                        onClick={() => setDeletingPreset(preset)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <h3 className="text-base font-semibold leading-snug">
                {preset.name}
              </h3>

              {preset.description && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {preset.description}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-1.5">
                {previewItems.map((item) => (
                  <span
                    key={item.eqModelId}
                    className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary/55 px-2 py-0.5 text-[11px] text-foreground/90"
                  >
                    <span className="truncate">{item.modelName}</span>
                    {item.quantity > 1 && (
                      <span className="shrink-0 font-semibold text-primary-text">
                        ×{item.quantity}
                      </span>
                    )}
                  </span>
                ))}
                {restCount > 0 && (
                  <span className="inline-flex items-center rounded-md bg-secondary/40 px-2 py-0.5 text-[11px] text-muted-foreground">
                    +{restCount} поз.
                  </span>
                )}
              </div>

              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                <div className="min-w-0 text-xs">
                  {availability ? (
                    availability.status === "allFree" ? (
                      <span className="font-medium text-[var(--success)]">
                        Всё свободно на даты
                      </span>
                    ) : availability.status === "partial" ? (
                      <span className="font-medium text-amber-700 dark:text-amber-300">
                        Свободно {availability.availableUnits} из{" "}
                        {availability.requestedUnits} ед.
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        Занято на выбранные даты
                      </span>
                    )
                  ) : (
                    <span className="text-muted-foreground">
                      {preset.items.length} поз.
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={
                    availability?.status === "noneFree" ? "outline" : "default"
                  }
                  onClick={() => handleSelectPreset(preset)}
                >
                  Подобрать оборудование
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      {applyingPreset && (
        <PresetApplyDialog
          key={applyingPreset.id}
          preset={applyingPreset}
          initialPeriod={period}
          navigateToCart={navigateToCart}
          onApplied={onApplied}
          onClose={() => setApplyingPreset(null)}
        />
      )}

      {editorState.open && (
        <PresetEditorDialog
          open={editorState.open}
          mode="personal"
          preset={editorState.preset}
          catalog={catalog}
          onOpenChange={(open) =>
            setEditorState((current) => ({ ...current, open }))
          }
          onSaved={(saved) => {
            toast.success(
              editorState.preset
                ? `Шаблон «${saved.name}» обновлён`
                : `Шаблон «${saved.name}» создан`,
            );
            onPresetsChanged();
          }}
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
            <DialogTitle>Удалить шаблон?</DialogTitle>
            <DialogDescription>
              Личный шаблон «{deletingPreset?.name}» будет удалён без
              возможности восстановления.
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
    </section>
  );
}
