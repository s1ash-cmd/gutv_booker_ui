"use client";

import { BookmarkPlus } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { EquipmentPresetDto } from "@/app/models/preset/preset";
import { ErrorMessage } from "@/components/ErrorMessage";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { pluralize, unitForms } from "@/lib/bookingPresentation";
import { presetApi } from "@/lib/presetApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

type SaveCartPresetDialogProps = {
  open: boolean;
  cartItems: Array<{ eqModelId: number; quantity: number }>;
  draftReason: string;
  savedServerReason: string;
  onOpenChange: (open: boolean) => void;
  onSaved: (preset: EquipmentPresetDto) => void;
};

export function SaveCartPresetDialog({
  open,
  cartItems,
  draftReason,
  savedServerReason,
  onOpenChange,
  onSaved,
}: SaveCartPresetDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [includeReason, setIncludeReason] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedReason = draftReason.trim();
  const totalUnits = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (!open) return;
    setName(trimmedReason ? trimmedReason.slice(0, 100) : "");
    setDescription("");
    setIncludeReason(Boolean(trimmedReason));
    setError(null);
  }, [open, trimmedReason]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Название шаблона должно содержать не менее 2 символов.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const serverReasonMatches = trimmedReason === savedServerReason.trim();
      const saved =
        !includeReason || serverReasonMatches
          ? await presetApi.create_my_from_cart(
              trimmedName,
              description.trim() || null,
              includeReason,
            )
          : await presetApi.create_my({
              name: trimmedName,
              description: description.trim() || null,
              defaultReason: trimmedReason.slice(0, 200),
              items: cartItems.map((item) => ({
                eqModelId: item.eqModelId,
                quantity: item.quantity,
              })),
            });
      onSaved(saved);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Не удалось сохранить шаблон"));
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
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookmarkPlus className="size-5 text-primary" aria-hidden="true" />
            Сохранить как шаблон
          </DialogTitle>
          <DialogDescription>
            Сохранится набор моделей ({cartItems.length} поз.,{" "}
            {pluralize(totalUnits, unitForms)}). При применении шаблона
            свободное оборудование подберётся автоматически.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-4"
        >
          {error && <ErrorMessage message={error} />}

          <div className="space-y-1.5">
            <Label htmlFor="save-preset-name">
              Название шаблона <span className="text-destructive">*</span>
            </Label>
            <Input
              id="save-preset-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              placeholder="Например: Репортаж с мероприятия"
              disabled={saving}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="save-preset-desc">Описание (необязательно)</Label>
            <Textarea
              id="save-preset-desc"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Краткая пометка для себя"
              disabled={saving}
            />
          </div>

          {trimmedReason && (
            <label
              htmlFor="save-preset-include-reason"
              className="flex cursor-pointer items-center gap-2 text-xs"
            >
              <Checkbox
                id="save-preset-include-reason"
                checked={includeReason}
                onCheckedChange={(checked) =>
                  setIncludeReason(checked === true)
                }
                disabled={saving}
              />
              <span className="min-w-0 flex-1 text-muted-foreground">
                Сохранить причину бронирования:{" "}
                <strong className="font-medium text-foreground">
                  «{trimmedReason}»
                </strong>
              </span>
            </label>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              Отмена
            </Button>
            <Button
              type="submit"
              disabled={saving || cartItems.length === 0}
              className="w-full sm:w-auto"
            >
              {saving ? "Сохранение…" : "Сохранить шаблон"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
