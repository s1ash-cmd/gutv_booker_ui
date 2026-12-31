import type { BookingResponseDto } from "@/app/models/booking/booking";
import {
  type EqItemResponseDto,
  type EqModelResponseDto,
  type EqPhotoDto,
  EquipmentAccess,
  EquipmentCategory,
} from "@/app/models/equipment/equipment";
import type { BookingDetailsFragment as GraphqlBooking } from "./graphql.generated";

export type GraphqlEquipmentModel = {
  id: number;
  name: string;
  description: string;
  category: keyof typeof EquipmentCategory | number | string;
  access: keyof typeof EquipmentAccess | number | string;
  attributesJson?: string | null;
  photos?: EqPhotoDto[] | null;
};

export type GraphqlEquipmentItem = {
  id: number;
  inventoryNumber: string;
  operable: boolean;
  eqModel?: {
    name: string;
    category: keyof typeof EquipmentCategory | number | string;
  } | null;
};

export type { BookingDetailsFragment as GraphqlBooking } from "./graphql.generated";
export { BookingDetailsFields as bookingFields } from "./graphql.generated";

const categoryMap: Record<string, EquipmentCategory> = {
  Camera: EquipmentCategory.Camera,
  Lens: EquipmentCategory.Lens,
  Card: EquipmentCategory.Card,
  Battery: EquipmentCategory.Battery,
  Charger: EquipmentCategory.Charger,
  Sound: EquipmentCategory.Sound,
  Stand: EquipmentCategory.Stand,
  Light: EquipmentCategory.Light,
  Filters: EquipmentCategory.Filters,
  Other: EquipmentCategory.Other,
};

const accessMap: Record<string, EquipmentAccess> = {
  User: EquipmentAccess.User,
  Osnova: EquipmentAccess.Osnova,
  Ronin: EquipmentAccess.Ronin,
};

export function parseJsonObject(
  value?: string | null,
): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function mapEquipmentCategory(value: GraphqlEquipmentModel["category"]) {
  if (typeof value === "number") {
    return value as EquipmentCategory;
  }

  return categoryMap[String(value)] ?? EquipmentCategory.Other;
}

export function mapEquipmentAccess(value: GraphqlEquipmentModel["access"]) {
  if (typeof value === "number") {
    return value as EquipmentAccess;
  }

  return accessMap[String(value)] ?? EquipmentAccess.User;
}

export function mapEquipmentModel(
  model: GraphqlEquipmentModel,
): EqModelResponseDto {
  return {
    id: model.id,
    name: model.name,
    description: model.description,
    category: mapEquipmentCategory(model.category),
    access: mapEquipmentAccess(model.access),
    attributes: parseJsonObject(model.attributesJson),
    ...(model.photos && {
      photos: [...model.photos].sort(
        (a, b) => a.order - b.order || a.id - b.id,
      ),
    }),
  };
}

export function mapEquipmentItem(
  item: GraphqlEquipmentItem,
): EqItemResponseDto {
  const category = item.eqModel?.category;

  return {
    id: item.id,
    inventoryNumber: item.inventoryNumber,
    available: item.operable,
    modelName: item.eqModel?.name ?? null,
    modelCategory:
      category === undefined || category === null
        ? null
        : (EquipmentCategory[mapEquipmentCategory(category)] ?? null),
  };
}

export function mapBooking(booking: GraphqlBooking): BookingResponseDto {
  return {
    id: booking.id,
    revision: booking.revision,
    userId: booking.user.id ?? null,
    userName: booking.user.name,
    userRole: booking.user.role,
    userAvatarSeed: booking.user.avatarSeed ?? null,
    userAvatarUrl: booking.user.avatarUrl ?? null,
    login: booking.user.login,
    telegramUsername: booking.user.telegramUsername ?? "",
    reason: booking.reason,
    creationTime: booking.creationTime,
    startTime: booking.startTime,
    endTime: booking.endTime,
    status: booking.status,
    equipmentModelIds: booking.bookingItems.map((item) => ({
      id: item.id,
      equipmentItemId: item.eqItemId,
      modelId: item.eqItem.eqModel.id,
      modelName: item.eqItem.eqModel.name,
      modelCategory: mapEquipmentCategory(item.eqItem.eqModel.category),
      inventoryNumber: item.eqItem.inventoryNumber,
      startDate: item.startDate,
      endDate: item.endDate,
      isReturned: item.isReturned,
      isExplicitlySelected: item.isExplicitlySelected,
    })),
    warnings: parseJsonObject(booking.warningsJson),
    comment: booking.comment?.trim() ? booking.comment : null,
    adminComment: booking.adminComment?.trim() ? booking.adminComment : null,
  };
}

export const equipmentModelFields = `
  id
  name
  description
  category
  access
  attributesJson
`;

export const equipmentItemFields = `
  id
  inventoryNumber
  operable
  eqModel {
    name
    category
  }
`;
