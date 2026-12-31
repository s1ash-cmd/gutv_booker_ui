import type { CartEquipmentOption } from "../app/models/cart/cart";
import { EquipmentAccess } from "../app/models/equipment/equipment";
import type {
  EquipmentPresetDto,
  EquipmentPresetItemDto,
} from "../app/models/preset/preset";
import { hasRoninAccess } from "./roles";

export type PresetItemAccessState =
  | "allowed"
  | "osnovaWarning"
  | "roninBlocked";

export function getPresetItemAccessState(
  access: EquipmentAccess,
  userRole?: string | null,
): PresetItemAccessState {
  if (access === EquipmentAccess.Ronin && !hasRoninAccess(userRole)) {
    return "roninBlocked";
  }
  if (
    access === EquipmentAccess.Osnova &&
    userRole !== "Osnova" &&
    userRole !== "Ronin" &&
    userRole !== "Admin"
  ) {
    return "osnovaWarning";
  }
  return "allowed";
}

export function isOptionSelectable(option: CartEquipmentOption): boolean {
  return !option.archived && option.operable && option.available !== false;
}

/**
 * Picks up to `item.quantity` selectable inventory units for each model in a preset.
 * When merging into an existing cart, units not already in the cart are preferred first
 * so the user gets fresh units without colliding with their existing selection.
 */
export function autoSelectPresetItems(
  items: EquipmentPresetItemDto[],
  optionsByModel: Record<number, CartEquipmentOption[]>,
  context: {
    userRole?: string | null;
    existingCartIdsByModel?: Record<number, number[]>;
    replaceCart?: boolean;
  } = {},
): Record<number, number[]> {
  const {
    userRole,
    existingCartIdsByModel = {},
    replaceCart = false,
  } = context;
  const result: Record<number, number[]> = {};

  for (const item of items) {
    if (
      getPresetItemAccessState(item.modelAccess, userRole) === "roninBlocked"
    ) {
      result[item.eqModelId] = [];
      continue;
    }

    const options = optionsByModel[item.eqModelId] ?? [];
    const selectable = options.filter(isOptionSelectable);
    const alreadyInCart = replaceCart
      ? new Set<number>()
      : new Set(existingCartIdsByModel[item.eqModelId] ?? []);

    const freshUnits = selectable.filter((opt) => !alreadyInCart.has(opt.id));
    const existingUnits = selectable.filter((opt) => alreadyInCart.has(opt.id));
    const prioritized = [...freshUnits, ...existingUnits];

    result[item.eqModelId] = prioritized
      .slice(0, item.quantity)
      .map((opt) => opt.id);
  }

  return result;
}

export type PresetCatalogAvailability = {
  requestedUnits: number;
  availableUnits: number;
  shortageModels: number;
  status: "allFree" | "partial" | "noneFree";
};

/**
 * Evaluates a preset against the catalog's date-range availability counts map.
 */
export function evaluatePresetAvailability(
  preset: EquipmentPresetDto,
  counts: Map<number, number>,
): PresetCatalogAvailability {
  let requestedUnits = 0;
  let availableUnits = 0;
  let shortageModels = 0;

  for (const item of preset.items) {
    requestedUnits += item.quantity;
    const free = counts.get(item.eqModelId) ?? 0;
    const covered = Math.min(item.quantity, free);
    availableUnits += covered;
    if (covered < item.quantity) {
      shortageModels += 1;
    }
  }

  const status =
    requestedUnits > 0 && shortageModels === 0
      ? "allFree"
      : availableUnits > 0
        ? "partial"
        : "noneFree";

  return {
    requestedUnits,
    availableUnits,
    shortageModels,
    status,
  };
}
