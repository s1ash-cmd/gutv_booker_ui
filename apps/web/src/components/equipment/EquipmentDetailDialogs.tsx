"use client";

import { Plus, X } from "lucide-react";
import type { FormEvent } from "react";
import type {
  EqItemResponseDto,
  EqModelResponseDto,
  EqPhotoDto,
} from "@/app/models/equipment/equipment";
import { ErrorMessage } from "@/components/ErrorMessage";
import { BookingPeriodPicker } from "@/components/equipment/BookingPeriodPicker";
import { EquipmentPhotos } from "@/components/equipment/EquipmentPhotos";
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
import type { BookingPeriod } from "@/lib/bookingPeriod";

export interface EquipmentEditAttribute {
  id: string;
  key: string;
  value: string;
}

interface EquipmentDetailDialogsProps {
  model: EqModelResponseDto;
  isAdmin: boolean;
  showDatePicker: boolean;
  setShowDatePicker: (open: boolean) => void;
  period: BookingPeriod;
  rangeLoading: boolean;
  rangeError: string | null;
  setRangeError: (value: string | null) => void;
  onConfirmPeriod: (period: BookingPeriod) => Promise<void>;
  onClearPeriod: () => void;
  showShortNoticeWarning: boolean;
  showEditDialog: boolean;
  setShowEditDialog: (open: boolean) => void;
  editName: string;
  setEditName: (value: string) => void;
  editDescription: string;
  setEditDescription: (value: string) => void;
  editAttributes: EquipmentEditAttribute[];
  onAddEditAttribute: () => void;
  onRemoveEditAttribute: (index: number) => void;
  onUpdateEditAttribute: (
    index: number,
    field: "key" | "value",
    value: string,
  ) => void;
  onUpdateModelProperties: (event: FormEvent) => void;
  onPhotosChange: (update: (photos: EqPhotoDto[]) => EqPhotoDto[]) => void;
  editingModel: boolean;
  adminError: string | null;
  showDeleteModelDialog: boolean;
  setShowDeleteModelDialog: (open: boolean) => void;
  deletingModel: boolean;
  onDeleteModel: () => void;
  itemPendingDelete: EqItemResponseDto | null;
  setItemPendingDelete: (item: EqItemResponseDto | null) => void;
  deletingItemId: number | null;
  onDeleteItem: () => void;
}

export function EquipmentDetailDialogs({
  model,
  isAdmin,
  showDatePicker,
  setShowDatePicker,
  period,
  rangeLoading,
  rangeError,
  setRangeError,
  onConfirmPeriod,
  onClearPeriod,
  showShortNoticeWarning,
  showEditDialog,
  setShowEditDialog,
  editName,
  setEditName,
  editDescription,
  setEditDescription,
  editAttributes,
  onAddEditAttribute,
  onRemoveEditAttribute,
  onUpdateEditAttribute,
  onUpdateModelProperties,
  onPhotosChange,
  editingModel,
  adminError,
  showDeleteModelDialog,
  setShowDeleteModelDialog,
  deletingModel,
  onDeleteModel,
  itemPendingDelete,
  setItemPendingDelete,
  deletingItemId,
  onDeleteItem,
}: EquipmentDetailDialogsProps) {
  return (
    <>
      <BookingPeriodPicker
        open={showDatePicker}
        onOpenChange={(open) => {
          setShowDatePicker(open);
          if (!open) setRangeError(null);
        }}
        period={period}
        submitting={rangeLoading}
        error={rangeError}
        title="Проверка доступности"
        description="Выберите один день или период. Время московское."
        submitLabel="Проверить наличие"
        showShortNoticeWarning={showShortNoticeWarning}
        closeOnSubmit={false}
        onChange={onConfirmPeriod}
        onClear={onClearPeriod}
      />

      <Dialog
        open={showEditDialog}
        onOpenChange={(open) => {
          if (!editingModel) setShowEditDialog(open);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[520px]">
          <form onSubmit={onUpdateModelProperties} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Свойства оборудования</DialogTitle>
              <DialogDescription>
                Измените название, описание и характеристики модели.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <Label htmlFor="equipment-name">Название</Label>
              <Input
                id="equipment-name"
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                disabled={editingModel}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="equipment-description">
                Описание (необязательно)
              </Label>
              <Textarea
                id="equipment-description"
                placeholder="Подробное описание оборудования"
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                rows={4}
                disabled={editingModel}
              />
              <p className="text-xs text-muted-foreground">
                Если заполнено — не менее 5 символов.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <Label>Атрибуты</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onAddEditAttribute}
                  disabled={editingModel}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Добавить
                </Button>
              </div>

              {editAttributes.length > 0 ? (
                <div className="space-y-3">
                  {editAttributes.map((attribute, index) => (
                    <div
                      key={attribute.id}
                      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
                    >
                      <div className="flex-1">
                        <Input
                          placeholder="Название"
                          value={attribute.key}
                          onChange={(event) =>
                            onUpdateEditAttribute(
                              index,
                              "key",
                              event.target.value,
                            )
                          }
                          disabled={editingModel}
                        />
                      </div>

                      <div className="flex-1">
                        <Input
                          placeholder="Значение"
                          value={attribute.value}
                          onChange={(event) =>
                            onUpdateEditAttribute(
                              index,
                              "value",
                              event.target.value,
                            )
                          }
                          disabled={editingModel}
                        />
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onRemoveEditAttribute(index)}
                        disabled={editingModel}
                        title="Удалить атрибут"
                        aria-label={`Удалить атрибут ${index + 1}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Добавьте характеристики оборудования: крепление, фокусное
                  расстояние, вес и другие параметры.
                </p>
              )}
            </div>

            {isAdmin && (
              <div className="space-y-2">
                <Label>Фотографии</Label>
                <EquipmentPhotos
                  modelId={model.id}
                  name={model.name}
                  photos={model.photos ?? []}
                  isAdmin
                  onPhotosChange={onPhotosChange}
                />
                <p className="text-xs text-muted-foreground">
                  Изменения фотографий сохраняются сразу.
                </p>
              </div>
            )}

            {adminError && <ErrorMessage message={adminError} />}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowEditDialog(false)}
                disabled={editingModel}
              >
                Отмена
              </Button>
              <Button type="submit" disabled={editingModel}>
                {editingModel ? "Сохраняем..." : "Сохранить"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showDeleteModelDialog}
        onOpenChange={(open) => {
          if (!deletingModel) setShowDeleteModelDialog(open);
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Удалить модель?</DialogTitle>
            <DialogDescription>
              Модель и все ее экземпляры будут удалены из каталога.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteModelDialog(false)}
              disabled={deletingModel}
            >
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={onDeleteModel}
              disabled={deletingModel}
            >
              {deletingModel ? "Удаляем..." : "Удалить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={itemPendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && deletingItemId === null) {
            setItemPendingDelete(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Удалить экземпляр?</DialogTitle>
            <DialogDescription>
              Экземпляр {itemPendingDelete?.inventoryNumber} исчезнет из
              каталога и из выбора при бронировании. Если его уже бронировали,
              прошлые бронирования сохранят этот инвентарный номер, а новый
              экземпляр его не получит. Экземпляр в действующем бронировании
              удалить нельзя.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setItemPendingDelete(null)}
              disabled={deletingItemId !== null}
            >
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={onDeleteItem}
              disabled={deletingItemId !== null}
            >
              {deletingItemId !== null ? "Удаляем..." : "Удалить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
