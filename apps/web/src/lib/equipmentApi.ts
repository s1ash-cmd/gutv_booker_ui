import {
  type CreateEqModelRequestDto,
  type EqModelWithItemsDto,
  type EqPhotoDto,
  EquipmentCategory,
} from "@/app/models/equipment/equipment";
import { graphqlNamedEnumLiteral, graphqlRequest } from "./api";
import { authenticatedGraphqlRequest, readSession } from "./authApi";
import * as gql from "./graphql.generated";
import {
  type GraphqlEquipmentItem,
  type GraphqlEquipmentModel,
  equipmentItemFields as itemFields,
  mapEquipmentItem as mapItem,
  mapEquipmentModel as mapModel,
  equipmentModelFields as modelFields,
} from "./graphqlMappers";
import { invalidateEquipmentCaches, queryCache } from "./queryCache";

const CATALOG_TTL_MS = 30_000;
const RECOMMENDATIONS_TTL_MS = 60_000;
const ITEMS_TTL_MS = 30_000;
const DETAILS_TTL_MS = 15_000;

type GraphqlEquipmentModelWithItems = GraphqlEquipmentModel & {
  items: GraphqlEquipmentItem[];
};

function buildEquipmentInputVariables(data: CreateEqModelRequestDto) {
  const category = graphqlNamedEnumLiteral(
    EquipmentCategory[data.category],
    "Other",
  );
  const attributesJson = JSON.stringify(data.attributes ?? {});
  const description = data.description?.trim() ?? "";

  return {
    name: data.name,
    description,
    category,
    osnova: Boolean(data.osnova),
    attributesJson,
    ...(data.initialItemCount !== undefined
      ? { initialItemCount: data.initialItemCount }
      : {}),
  };
}

export const equipmentApi = {
  peek_catalog: (onlyMine: boolean) =>
    queryCache.peek<CatalogModel[]>(`equipment:catalog:${onlyMine}`, {
      persist: true,
    }),

  get_catalog: async (onlyMine: boolean, options?: { force?: boolean }) => {
    const data = await queryCache.getOrFetch(
      `equipment:catalog:${onlyMine}`,
      async () => {
        const { equipmentCatalog } =
          await authenticatedGraphqlRequest<gql.EquipmentCatalogQuery>(
            gql.EquipmentCatalogDocument,
            { onlyMine } satisfies gql.EquipmentCatalogQueryVariables,
          );
        return equipmentCatalog.map((entry) => ({
          ...mapModel(entry),
          itemsCount: entry.itemsCount,
        }));
      },
      { ttlMs: CATALOG_TTL_MS, force: options?.force, persist: true },
    );
    if (!onlyMine) {
      // Full catalog already contains all fields needed for recommendations and inventory counts.
      queryCache.set("equipment:recommendations", data, RECOMMENDATIONS_TTL_MS);
      queryCache.set(
        "equipment:inventory-counts",
        Object.fromEntries(data.map(({ id, itemsCount }) => [id, itemsCount])),
        RECOMMENDATIONS_TTL_MS,
      );
    }
    return data;
  },

  get_availability_counts: async (start: string, end: string) => {
    const { equipmentAvailabilityCounts } =
      await authenticatedGraphqlRequest<gql.EquipmentAvailabilityCountsQuery>(
        gql.EquipmentAvailabilityCountsDocument,
        { start, end } satisfies gql.EquipmentAvailabilityCountsQueryVariables,
      );
    return new Map(
      equipmentAvailabilityCounts.map(({ modelId, count }) => [modelId, count]),
    );
  },

  get_inventory_counts: async (options?: {
    force?: boolean;
  }): Promise<Record<number, number>> =>
    queryCache.getOrFetch(
      "equipment:inventory-counts",
      async () => {
        const { equipmentCatalog } =
          await graphqlRequest<gql.EquipmentInventoryCountsQuery>(
            gql.EquipmentInventoryCountsDocument,
          );
        return Object.fromEntries(
          equipmentCatalog.map(({ id, itemsCount }) => [id, itemsCount]),
        );
      },
      { ttlMs: RECOMMENDATIONS_TTL_MS, force: options?.force },
    ),

  upload_photo: async (modelId: number, photo: Blob) => {
    if (photo.size > 5 * 1024 * 1024)
      throw new Error("Фото должно быть не больше 5 МБ");
    const { sessionId } = readSession();
    const imageBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Не удалось прочитать фото"));
      reader.onload = () => {
        const result = String(reader.result ?? "");
        const separator = result.indexOf(",");
        if (separator < 0) reject(new Error("Не удалось прочитать фото"));
        else resolve(result.slice(separator + 1));
      };
      reader.readAsDataURL(photo);
    });
    const current = readSession();
    if (current.sessionId !== sessionId || !current.signedIn) {
      const error = new Error(
        "Сессия изменилась. Повторите действие в текущем аккаунте",
      );
      error.name = "SessionChangedError";
      throw error;
    }
    const response = await authenticatedGraphqlRequest<{
      uploadEquipmentPhoto: EqPhotoDto;
    }>(
      `mutation UploadEquipmentPhoto($modelId: Int!, $imageBase64: String!) {
        uploadEquipmentPhoto(modelId: $modelId, imageBase64: $imageBase64) { id url order }
      }`,
      { modelId, imageBase64 },
    );
    invalidateEquipmentCaches();
    return response.uploadEquipmentPhoto;
  },

  delete_photo: async (modelId: number, photoId: number) => {
    await authenticatedGraphqlRequest<{ deleteEquipmentPhoto: boolean }>(
      `mutation DeleteEquipmentPhoto($modelId: Int!, $photoId: Int!) {
        deleteEquipmentPhoto(modelId: $modelId, photoId: $photoId)
      }`,
      { modelId, photoId },
    );
    invalidateEquipmentCaches();
  },

  create_model: async (data: CreateEqModelRequestDto) => {
    const response = await authenticatedGraphqlRequest<{
      createEquipmentModel: GraphqlEquipmentModel;
    }>(
      `
        mutation CreateEquipmentModel($input: CreateEqModelInput!) {
          createEquipmentModel(input: $input) {
            ${modelFields}
          }
        }
      `,
      { input: buildEquipmentInputVariables(data) },
    );

    invalidateEquipmentCaches();
    return mapModel(response.createEquipmentModel);
  },

  get_models_with_items: async () => {
    const response = await graphqlRequest<{
      equipmentModelsWithItems: GraphqlEquipmentModelWithItems[];
    }>(
      `
        query EquipmentModelsWithItems {
          equipmentModelsWithItems {
            ${modelFields}
            items {
              ${itemFields}
            }
          }
        }
      `,
    );

    return response.equipmentModelsWithItems.map((model) => ({
      ...mapModel(model),
      items: model.items.map(mapItem),
    })) as EqModelWithItemsDto[];
  },

  peek_recommendations: () =>
    queryCache.peek<CatalogModel[]>("equipment:recommendations"),

  get_recommendations: async (options?: { force?: boolean }) => {
    const data = await queryCache.getOrFetch(
      "equipment:recommendations",
      async () => {
        const { equipmentCatalog } =
          await graphqlRequest<gql.EquipmentRecommendationsQuery>(
            gql.EquipmentRecommendationsDocument,
          );
        return equipmentCatalog.map((entry) => ({
          ...mapModel({ ...entry, description: "" }),
          itemsCount: entry.itemsCount,
        }));
      },
      { ttlMs: RECOMMENDATIONS_TTL_MS, force: options?.force },
    );
    queryCache.set(
      "equipment:inventory-counts",
      Object.fromEntries(data.map(({ id, itemsCount }) => [id, itemsCount])),
      RECOMMENDATIONS_TTL_MS,
    );
    return data;
  },

  get_all_models: async () => {
    const response = await graphqlRequest<{
      allEquipmentModels: GraphqlEquipmentModel[];
    }>(
      `
        query AllEquipmentModels {
          allEquipmentModels {
            ${modelFields}
            photos { id url order }
          }
        }
      `,
    );

    return response.allEquipmentModels.map(mapModel);
  },

  peek_details: (id: number) =>
    queryCache.peek<{
      model: ReturnType<typeof mapModel>;
      items: ReturnType<typeof mapItem>[];
    }>(`equipment:details:${id}`),

  prefetch_details: (id: number) => {
    if (!Number.isInteger(id) || id <= 0) return;
    if (queryCache.peek(`equipment:details:${id}`)?.fresh) return;
    void equipmentApi.get_details(id).catch(() => undefined);
  },

  get_details: async (id: number, options?: { force?: boolean }) =>
    queryCache.getOrFetch(
      `equipment:details:${id}`,
      async () => {
        const { equipmentModelById, equipmentItemsByModel } =
          await graphqlRequest<gql.EquipmentDetailsQuery>(
            gql.EquipmentDetailsDocument,
            { id } satisfies gql.EquipmentDetailsQueryVariables,
          );
        return {
          model: mapModel(equipmentModelById),
          items: equipmentItemsByModel.map((item) =>
            mapItem({ ...item, eqModel: equipmentModelById }),
          ),
        };
      },
      { ttlMs: DETAILS_TTL_MS, force: options?.force },
    ),

  get_model_by_name: async (name: string) => {
    const response = await graphqlRequest<{
      equipmentModelsByName: GraphqlEquipmentModel[];
    }>(
      `
        query EquipmentModelsByName($name: String!) {
          equipmentModelsByName(name: $name) {
            ${modelFields}
          }
        }
      `,
      { name },
    );

    return response.equipmentModelsByName.map(mapModel);
  },

  get_model_by_category: async (category: EquipmentCategory) => {
    const categoryLiteral = graphqlNamedEnumLiteral(
      EquipmentCategory[category],
      "Other",
    );
    const response = await graphqlRequest<{
      equipmentModelsByCategory: GraphqlEquipmentModel[];
    }>(
      `
        query EquipmentModelsByCategory {
          equipmentModelsByCategory(category: ${categoryLiteral}) {
            ${modelFields}
          }
        }
      `,
    );

    return response.equipmentModelsByCategory.map(mapModel);
  },

  available_models_to_me: async () => {
    const response = await authenticatedGraphqlRequest<{
      availableEquipmentModelsToMe: GraphqlEquipmentModel[];
    }>(
      `
        query AvailableEquipmentModelsToMe {
          availableEquipmentModelsToMe {
            ${modelFields}
          }
        }
      `,
    );

    return response.availableEquipmentModelsToMe.map(mapModel);
  },

  get_available_items_by_model: async (
    modelId: number,
    startIso: string,
    endIso: string,
  ) => {
    const response = await graphqlRequest<{
      availableEquipmentItemsByModel: GraphqlEquipmentItem[];
    }>(
      `
        query AvailableEquipmentItemsByModel(
          $modelId: Int!
          $start: DateTime!
          $end: DateTime!
        ) {
          availableEquipmentItemsByModel(
            modelId: $modelId
            start: $start
            end: $end
          ) {
            ${itemFields}
          }
        }
      `,
      {
        modelId,
        start: startIso,
        end: endIso,
      },
    );

    return response.availableEquipmentItemsByModel.map(mapItem);
  },

  update_model: async (id: number, data: CreateEqModelRequestDto) => {
    await authenticatedGraphqlRequest<{
      updateEquipmentModel: GraphqlEquipmentModel;
    }>(
      `
        mutation UpdateEquipmentModel($id: Int!, $input: CreateEqModelInput!) {
          updateEquipmentModel(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        id,
        input: buildEquipmentInputVariables(data),
      },
    );

    invalidateEquipmentCaches();
    return "Модель оборудования обновлена";
  },

  update_model_properties: async (
    id: number,
    data: { name: string; description: string; attributesJson?: string },
  ) => {
    const response = await authenticatedGraphqlRequest<{
      updateEquipmentModelProperties: GraphqlEquipmentModel;
    }>(
      `
        mutation UpdateEquipmentModelProperties(
          $id: Int!
          $input: UpdateEqModelPropertiesInput!
        ) {
          updateEquipmentModelProperties(id: $id, input: $input) {
            ${modelFields}
          }
        }
      `,
      {
        id,
        input: data,
      },
    );

    invalidateEquipmentCaches();
    return mapModel(response.updateEquipmentModelProperties);
  },

  delete_model: async (id: number) => {
    await authenticatedGraphqlRequest<{ deleteEquipmentModel: boolean }>(
      `
        mutation DeleteEquipmentModel($id: Int!) {
          deleteEquipmentModel(id: $id)
        }
      `,
      { id },
    );

    invalidateEquipmentCaches();
    return "Модель оборудования удалена";
  },

  create_item: async (equipmentModelId: number) => {
    const response = await authenticatedGraphqlRequest<{
      createEquipmentItem: GraphqlEquipmentItem;
    }>(
      `
        mutation CreateEquipmentItem($equipmentModelId: Int!) {
          createEquipmentItem(equipmentModelId: $equipmentModelId) {
            ${itemFields}
          }
        }
      `,
      { equipmentModelId },
    );

    invalidateEquipmentCaches();
    return mapItem(response.createEquipmentItem);
  },

  peek_all_items: () =>
    queryCache.peek<ReturnType<typeof mapItem>[]>("equipment:all-items"),

  get_all_items: async (options?: { force?: boolean }) =>
    queryCache.getOrFetch(
      "equipment:all-items",
      async () => {
        const response = await graphqlRequest<{
          allEquipmentItems: GraphqlEquipmentItem[];
        }>(
          `
            query AllEquipmentItems {
              allEquipmentItems {
                ${itemFields}
              }
            }
          `,
        );

        return response.allEquipmentItems.map(mapItem);
      },
      { ttlMs: ITEMS_TTL_MS, force: options?.force },
    ),

  get_item_by_id: async (id: number) => {
    const response = await graphqlRequest<{
      equipmentItemById: GraphqlEquipmentItem;
    }>(
      `
        query EquipmentItemById($id: Int!) {
          equipmentItemById(id: $id) {
            ${itemFields}
          }
        }
      `,
      { id },
    );

    return mapItem(response.equipmentItemById);
  },

  get_items_by_model: async (modelId: number) => {
    const response = await graphqlRequest<{
      equipmentItemsByModel: GraphqlEquipmentItem[];
    }>(
      `
        query EquipmentItemsByModel($modelId: Int!) {
          equipmentItemsByModel(modelId: $modelId) {
            ${itemFields}
          }
        }
      `,
      { modelId },
    );

    return response.equipmentItemsByModel.map(mapItem);
  },

  toggle_item_available: async (id: number) => {
    await authenticatedGraphqlRequest<{
      toggleEquipmentItemAvailability: GraphqlEquipmentItem;
    }>(
      `
        mutation ToggleEquipmentItemAvailability($id: Int!) {
          toggleEquipmentItemAvailability(id: $id) {
            id
            operable
          }
        }
      `,
      { id },
    );

    invalidateEquipmentCaches();
    return "Доступность экземпляра обновлена";
  },

  delete_item: async (id: number) => {
    await authenticatedGraphqlRequest<{ deleteEquipmentItem: boolean }>(
      `
        mutation DeleteEquipmentItem($id: Int!) {
          deleteEquipmentItem(id: $id)
        }
      `,
      { id },
    );

    invalidateEquipmentCaches();
    return "Экземпляр оборудования удален";
  },
};

export type CatalogModel = Awaited<
  ReturnType<typeof equipmentApi.get_catalog>
>[number];
