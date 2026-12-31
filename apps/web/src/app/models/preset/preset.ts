import type {
  EquipmentAccess,
  EquipmentCategory,
} from "@/app/models/equipment/equipment";

export interface EquipmentPresetItemDto {
  eqModelId: number;
  quantity: number;
  modelName: string;
  modelCategory: EquipmentCategory;
  modelAccess: EquipmentAccess;
  itemsCount: number;
}

export interface EquipmentPresetDto {
  id: number;
  name: string;
  description: string;
  defaultReason: string | null;
  isStudio: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  items: EquipmentPresetItemDto[];
}

export interface PresetEquipmentInputDto {
  eqModelId: number;
  quantity: number;
}

export interface SaveEquipmentPresetInputDto {
  name: string;
  description?: string | null;
  defaultReason?: string | null;
  sortOrder?: number | null;
  items: PresetEquipmentInputDto[];
}
