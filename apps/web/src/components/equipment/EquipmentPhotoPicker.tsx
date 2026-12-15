"use client";

import type { EqPhotoDto } from "@/app/models/equipment/equipment";
import { PhotoPicker } from "@/components/photos/PhotoPicker";
import { equipmentApi } from "@/lib/equipmentApi";

export function EquipmentPhotoPicker({
  open,
  onOpenChange,
  modelId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelId: number;
  onSaved: (photo: EqPhotoDto) => void;
}) {
  return (
    <PhotoPicker
      open={open}
      onOpenChange={onOpenChange}
      title="Фото оборудования"
      description="Выберите одну или несколько фотографий. Каждую можно повернуть или обрезать."
      onSave={async (file) =>
        onSaved(await equipmentApi.upload_photo(modelId, file))
      }
    />
  );
}
