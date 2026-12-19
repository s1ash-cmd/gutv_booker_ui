"use client";

import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { Check, Plus, X } from "lucide-react";
import type { FormEvent } from "react";
import type { DateRange } from "react-day-picker";
import type {
  EqItemResponseDto,
  EqModelResponseDto,
  EqPhotoDto,
} from "@/app/models/equipment/equipment";
import { ErrorMessage } from "@/components/ErrorMessage";
import { EquipmentPhotos } from "@/components/equipment/EquipmentPhotos";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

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
  date: DateRange | undefined;
  setDate: (range: DateRange | undefined) => void;
  startTime: string;
  setStartTime: (value: string) => void;
  endTime: string;
  setEndTime: (value: string) => void;
  rangeLoading: boolean;
  rangeError: string | null;
  setRangeError: (value: string | null) => void;
  onConfirmDates: () => void;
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
  date,
  setDate,
  startTime,
  setStartTime,
  endTime,
  setEndTime,
  rangeLoading,
  rangeError,
  setRangeError,
  onConfirmDates,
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
      <Dialog open={showDatePicker} onOpenChange={setShowDatePicker}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[95vw] overflow-y-auto pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:max-w-[650px] md:max-w-[750px]">
          <DialogHeader>
            <DialogTitle>Выбор периода</DialogTitle>
            <DialogDescription>
              Выберите даты и время начала и окончания бронирования
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex justify-center w-full overflow-x-auto">
              <Calendar
                mode="range"
                selected={date}
                onSelect={setDate}
                numberOfMonths={2}
                locale={ru}
                className="rounded-lg border"
              />
            </div>

            <Separator />
            <div className="grid grid-cols-2 gap-3 px-2 sm:px-4">
              <div className="space-y-2">
                <Label htmlFor="start-time" className="text-xs sm:text-sm">
                  Время начала (МСК)
                </Label>
                <Input
                  id="start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="h-9 sm:h-10"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end-time" className="text-xs sm:text-sm">
                  Время окончания (МСК)
                </Label>
                <Input
                  id="end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="h-9 sm:h-10"
                />
              </div>
            </div>

            {date?.from && date?.to && (
              <div className="bg-primary/10 border border-primary/20 rounded-lg p-2 sm:p-3 mx-2 sm:mx-4">
                <p className="text-xs sm:text-sm font-medium text-center wrap-break-word">
                  {format(date.from, "d MMMM yyyy", { locale: ru })} в{" "}
                  {startTime} → {format(date.to, "d MMMM yyyy", { locale: ru })}{" "}
                  в {endTime} МСК
                </p>
              </div>
            )}

            {rangeError && (
              <div className="px-2 sm:px-4">
                <ErrorMessage message={rangeError} />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 pb-[env(safe-area-inset-bottom)] flex-col sm:flex-row">
            <Button
              variant="outline"
              onClick={() => {
                setShowDatePicker(false);
                setRangeError(null);
              }}
              className="w-full sm:w-auto"
            >
              Отмена
            </Button>
            <Button
              onClick={onConfirmDates}
              disabled={rangeLoading || !date?.from || !date?.to}
              className="w-full sm:w-auto"
            >
              {rangeLoading ? (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Проверяем...
                </span>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Применить
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
