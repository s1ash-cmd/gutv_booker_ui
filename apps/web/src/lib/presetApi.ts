import type {
  EquipmentPresetDto,
  SaveEquipmentPresetInputDto,
} from "@/app/models/preset/preset";
import { authenticatedGraphqlRequest } from "./authApi";
import * as gql from "./graphql.generated";
import { mapEquipmentAccess, mapEquipmentCategory } from "./graphqlMappers";
import { invalidatePresetCaches, queryCache } from "./queryCache";

const PRESETS_CACHE_KEY = "presets:list";
const PRESETS_TTL_MS = 30_000;

function mapPreset(
  preset: gql.EquipmentPresetFieldsFragment,
): EquipmentPresetDto {
  return {
    id: preset.id,
    name: preset.name,
    description: preset.description,
    defaultReason: preset.defaultReason ?? null,
    isStudio: preset.isStudio,
    sortOrder: preset.sortOrder,
    createdAt: preset.createdAt,
    updatedAt: preset.updatedAt,
    items: preset.items.map((item) => ({
      eqModelId: item.eqModelId,
      quantity: item.quantity,
      modelName: item.modelName,
      modelCategory: mapEquipmentCategory(item.modelCategory),
      modelAccess: mapEquipmentAccess(item.modelAccess),
      itemsCount: item.itemsCount,
    })),
  };
}

function toGraphqlInput(
  input: SaveEquipmentPresetInputDto,
): gql.SaveEquipmentPresetInput {
  return {
    name: input.name.trim(),
    description: input.description?.trim() ? input.description.trim() : null,
    defaultReason: input.defaultReason?.trim()
      ? input.defaultReason.trim()
      : null,
    sortOrder: input.sortOrder ?? null,
    items: input.items.map((item) => ({
      eqModelId: item.eqModelId,
      quantity: item.quantity,
    })),
  };
}

export const presetApi = {
  peek_list: () =>
    queryCache.peek<EquipmentPresetDto[]>(PRESETS_CACHE_KEY, {
      persist: true,
    }),

  list: async (options?: { force?: boolean }) =>
    queryCache.getOrFetch(
      PRESETS_CACHE_KEY,
      async () => {
        const { equipmentPresets } =
          await authenticatedGraphqlRequest<gql.EquipmentPresetsQuery>(
            gql.EquipmentPresetsDocument,
          );
        return equipmentPresets.map(mapPreset);
      },
      { ttlMs: PRESETS_TTL_MS, force: options?.force, persist: true },
    ),

  create_studio: async (input: SaveEquipmentPresetInputDto) => {
    const { createStudioPreset } =
      await authenticatedGraphqlRequest<gql.CreateStudioPresetMutation>(
        gql.CreateStudioPresetDocument,
        {
          input: toGraphqlInput(input),
        } satisfies gql.CreateStudioPresetMutationVariables,
      );
    invalidatePresetCaches();
    return mapPreset(createStudioPreset);
  },

  update_studio: async (id: number, input: SaveEquipmentPresetInputDto) => {
    const { updateStudioPreset } =
      await authenticatedGraphqlRequest<gql.UpdateStudioPresetMutation>(
        gql.UpdateStudioPresetDocument,
        {
          id,
          input: toGraphqlInput(input),
        } satisfies gql.UpdateStudioPresetMutationVariables,
      );
    invalidatePresetCaches();
    return mapPreset(updateStudioPreset);
  },

  delete_studio: async (id: number) => {
    const { deleteStudioPreset } =
      await authenticatedGraphqlRequest<gql.DeleteStudioPresetMutation>(
        gql.DeleteStudioPresetDocument,
        { id } satisfies gql.DeleteStudioPresetMutationVariables,
      );
    invalidatePresetCaches();
    return deleteStudioPreset;
  },

  create_my: async (input: SaveEquipmentPresetInputDto) => {
    const { createMyPreset } =
      await authenticatedGraphqlRequest<gql.CreateMyPresetMutation>(
        gql.CreateMyPresetDocument,
        {
          input: toGraphqlInput(input),
        } satisfies gql.CreateMyPresetMutationVariables,
      );
    invalidatePresetCaches();
    return mapPreset(createMyPreset);
  },

  create_my_from_cart: async (
    name: string,
    description?: string | null,
    includeReason = true,
  ) => {
    const { createMyPresetFromCart } =
      await authenticatedGraphqlRequest<gql.CreateMyPresetFromCartMutation>(
        gql.CreateMyPresetFromCartDocument,
        {
          name: name.trim(),
          description: description?.trim() ? description.trim() : null,
          includeReason,
        } satisfies gql.CreateMyPresetFromCartMutationVariables,
      );
    invalidatePresetCaches();
    return mapPreset(createMyPresetFromCart);
  },

  update_my: async (id: number, input: SaveEquipmentPresetInputDto) => {
    const { updateMyPreset } =
      await authenticatedGraphqlRequest<gql.UpdateMyPresetMutation>(
        gql.UpdateMyPresetDocument,
        {
          id,
          input: toGraphqlInput(input),
        } satisfies gql.UpdateMyPresetMutationVariables,
      );
    invalidatePresetCaches();
    return mapPreset(updateMyPreset);
  },

  delete_my: async (id: number) => {
    const { deleteMyPreset } =
      await authenticatedGraphqlRequest<gql.DeleteMyPresetMutation>(
        gql.DeleteMyPresetDocument,
        { id } satisfies gql.DeleteMyPresetMutationVariables,
      );
    invalidatePresetCaches();
    return deleteMyPreset;
  },
};
