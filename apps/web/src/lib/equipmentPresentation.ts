import {
  EquipmentAccess,
  EquipmentCategory,
} from "@/app/models/equipment/equipment";

export const equipmentCategoryNames: Record<EquipmentCategory, string> = {
  [EquipmentCategory.Camera]: "Камера",
  [EquipmentCategory.Lens]: "Объектив",
  [EquipmentCategory.Card]: "Карта памяти",
  [EquipmentCategory.Battery]: "Аккумулятор",
  [EquipmentCategory.Charger]: "Зарядное устройство",
  [EquipmentCategory.Sound]: "Звук",
  [EquipmentCategory.Stand]: "Штативы и стойки",
  [EquipmentCategory.Light]: "Свет",
  [EquipmentCategory.Filters]: "Фильтры и переходники",
  [EquipmentCategory.Other]: "Прочее",
};

export const equipmentAccessNames: Record<EquipmentAccess, string> = {
  [EquipmentAccess.User]: "Все пользователи",
  [EquipmentAccess.Osnova]: "Основа",
  [EquipmentAccess.Ronin]: "Требуется разрешение",
};
