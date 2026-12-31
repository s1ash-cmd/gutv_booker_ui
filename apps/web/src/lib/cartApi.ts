import type {
  ApplySelectionsToCartInputDto,
  CartEquipmentOption,
  CartResponseDto,
  UpdateCartDetailsDto,
} from "@/app/models/cart/cart";
import { authenticatedGraphqlRequest } from "./authApi";
import {
  bookingFields,
  type GraphqlBooking,
  type GraphqlEquipmentModel,
  mapBooking,
  mapEquipmentModel,
} from "./graphqlMappers";

export type CartEditGuard = {
  expectedEditingBookingId: number | null;
  expectedEditingRevision: number | null;
  expectedCartRevision?: number | null;
};

type GraphqlCart = {
  id: number;
  editingBookingId: number | null;
  editingBookingRevision?: number | null;
  revision?: number;
  reason: string;
  startTime: string | null;
  endTime: string | null;
  comment: string | null;
  updatedAt: string;
  items: GraphqlCartItem[];
};

type GraphqlCartItem = {
  id: number;
  eqModelId: number;
  quantity: number;
  selectedItemIds: number[];
  eqModel: Omit<GraphqlEquipmentModel, "description"> & {
    description?: string;
  };
};

function mapCart(cart: GraphqlCart): CartResponseDto {
  return {
    id: cart.id,
    editingBookingId: cart.editingBookingId,
    editingBookingRevision: cart.editingBookingRevision ?? null,
    ...(cart.revision !== undefined ? { revision: cart.revision } : {}),
    reason: cart.reason,
    startTime: cart.startTime,
    endTime: cart.endTime,
    comment: cart.comment,
    updatedAt: cart.updatedAt,
    items: cart.items.map((item) => ({
      id: item.id,
      eqModelId: item.eqModelId,
      quantity: item.quantity,
      selectedItemIds: item.selectedItemIds,
      model: mapEquipmentModel({
        ...item.eqModel,
        description: item.eqModel.description ?? "",
      }),
    })),
  };
}

const cartFields = `
  id
  editingBookingId
  editingBookingRevision
  revision
  reason
  startTime
  endTime
  comment
  updatedAt
  items {
    id
    eqModelId
    quantity
    selectedItemIds
    eqModel {
      id
      name
      category
      access
    }
  }
`;

export const cartApi = {
  get_my_cart: async () => {
    const data = await authenticatedGraphqlRequest<{ myCart: GraphqlCart }>(
      `
        query MyCart {
          myCart {
            ${cartFields}
          }
        }
      `,
    );

    return mapCart(data.myCart);
  },

  set_cart_details: async (
    input: UpdateCartDetailsDto,
    editGuard?: CartEditGuard,
  ) => {
    const filteredInput = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    );
    const data = await authenticatedGraphqlRequest<{
      setCartDetails: GraphqlCart;
    }>(
      editGuard
        ? `
        mutation SetCartDetails(
          $input: UpdateCartDetailsInput!
          $expectedEditingBookingId: Int
          $expectedEditingRevision: Int
          $expectedCartRevision: Int
        ) {
          setCartDetails(
            input: $input
            expectedEditingBookingId: $expectedEditingBookingId
            expectedEditingRevision: $expectedEditingRevision
            expectedCartRevision: $expectedCartRevision
          ) {
            ${cartFields}
          }
        }
      `
        : `
        mutation SetCartDetails($input: UpdateCartDetailsInput!) {
          setCartDetails(input: $input) {
            ${cartFields}
          }
        }
      `,
      // An omitted field keeps its saved value; null clears it.
      editGuard
        ? {
            input: filteredInput,
            expectedEditingBookingId: editGuard.expectedEditingBookingId,
            expectedEditingRevision: editGuard.expectedEditingRevision,
            expectedCartRevision: editGuard.expectedCartRevision ?? null,
          }
        : { input: filteredInput },
    );

    return mapCart(data.setCartDetails);
  },

  // The quantity of a position is the number of selected inventory numbers.
  add_cart_item: async (
    eqModelId: number,
    selectedItemId?: number,
    editGuard?: CartEditGuard,
  ) => {
    const data = await authenticatedGraphqlRequest<{
      addCartItem: GraphqlCart;
    }>(
      editGuard
        ? `
        mutation AddCartItem(
          $eqModelId: Int!
          $selectedItemId: Int
          $expectedEditingBookingId: Int
          $expectedEditingRevision: Int
          $expectedCartRevision: Int
        ) {
          addCartItem(
            eqModelId: $eqModelId
            selectedItemId: $selectedItemId
            expectedEditingBookingId: $expectedEditingBookingId
            expectedEditingRevision: $expectedEditingRevision
            expectedCartRevision: $expectedCartRevision
          ) {
            ${cartFields}
          }
        }
      `
        : `
        mutation AddCartItem($eqModelId: Int!, $selectedItemId: Int) {
          addCartItem(eqModelId: $eqModelId, selectedItemId: $selectedItemId) {
            ${cartFields}
          }
        }
      `,
      editGuard
        ? {
            eqModelId,
            selectedItemId: selectedItemId ?? null,
            expectedEditingBookingId: editGuard.expectedEditingBookingId,
            expectedEditingRevision: editGuard.expectedEditingRevision,
            expectedCartRevision: editGuard.expectedCartRevision ?? null,
          }
        : { eqModelId, selectedItemId: selectedItemId ?? null },
    );

    return mapCart(data.addCartItem);
  },

  set_cart_item_selection: async (
    eqModelId: number,
    selectedItemIds: number[],
    editGuard?: CartEditGuard,
  ) => {
    const data = await authenticatedGraphqlRequest<{
      setCartItemSelection: GraphqlCart;
    }>(
      editGuard
        ? `mutation SetCartItemSelection(
            $eqModelId: Int!
            $selectedItemIds: [Int!]!
            $expectedEditingBookingId: Int
            $expectedEditingRevision: Int
            $expectedCartRevision: Int
          ) {
            setCartItemSelection(
              eqModelId: $eqModelId
              selectedItemIds: $selectedItemIds
              expectedEditingBookingId: $expectedEditingBookingId
              expectedEditingRevision: $expectedEditingRevision
              expectedCartRevision: $expectedCartRevision
            ) { ${cartFields} }
          }`
        : `mutation SetCartItemSelection($eqModelId: Int!, $selectedItemIds: [Int!]!) {
            setCartItemSelection(eqModelId: $eqModelId, selectedItemIds: $selectedItemIds) { ${cartFields} }
          }`,
      editGuard
        ? {
            eqModelId,
            selectedItemIds,
            expectedEditingBookingId: editGuard.expectedEditingBookingId,
            expectedEditingRevision: editGuard.expectedEditingRevision,
            expectedCartRevision: editGuard.expectedCartRevision ?? null,
          }
        : { eqModelId, selectedItemIds },
    );
    return mapCart(data.setCartItemSelection);
  },

  get_equipment_options_batch: async (
    eqModelIds: number[],
    start: string | null,
    end: string | null,
  ): Promise<Record<number, CartEquipmentOption[]>> => {
    const uniqueIds = [...new Set(eqModelIds.filter((id) => id > 0))];
    if (uniqueIds.length === 0) return {};
    const data = await authenticatedGraphqlRequest<{
      cartEquipmentOptionsBatch: {
        modelId: number;
        options: CartEquipmentOption[];
      }[];
    }>(
      `query CartEquipmentOptionsBatch($eqModelIds: [Int!]!, $start: DateTime, $end: DateTime) {
        cartEquipmentOptionsBatch(eqModelIds: $eqModelIds, start: $start, end: $end) {
          modelId
          options {
            id
            inventoryNumber
            operable
            available
            archived
            conflicts {
              bookingId
              userName
              telegramUsername
              startTime
              endTime
              status
            }
          }
        }
      }`,
      { eqModelIds: uniqueIds, start, end },
    );
    return Object.fromEntries(
      data.cartEquipmentOptionsBatch.map(({ modelId, options }) => [
        modelId,
        options,
      ]),
    );
  },

  get_equipment_options: async (
    eqModelId: number,
    start: string | null,
    end: string | null,
  ) => {
    const data = await authenticatedGraphqlRequest<{
      cartEquipmentOptions: CartEquipmentOption[];
    }>(
      `query CartEquipmentOptions($eqModelId: Int!, $start: DateTime, $end: DateTime) {
        cartEquipmentOptions(eqModelId: $eqModelId, start: $start, end: $end) {
          id
          inventoryNumber
          operable
          available
          archived
          conflicts {
            bookingId
            userName
            telegramUsername
            startTime
            endTime
            status
          }
        }
      }`,
      { eqModelId, start, end },
    );
    return data.cartEquipmentOptions;
  },

  update_cart_item_quantity: async (
    eqModelId: number,
    quantity: number,
    editGuard?: CartEditGuard,
  ) => {
    const data = await authenticatedGraphqlRequest<{
      updateCartItemQuantity: GraphqlCart;
    }>(
      editGuard
        ? `
        mutation UpdateCartItemQuantity(
          $eqModelId: Int!
          $quantity: Int!
          $expectedEditingBookingId: Int
          $expectedEditingRevision: Int
          $expectedCartRevision: Int
        ) {
          updateCartItemQuantity(
            eqModelId: $eqModelId
            quantity: $quantity
            expectedEditingBookingId: $expectedEditingBookingId
            expectedEditingRevision: $expectedEditingRevision
            expectedCartRevision: $expectedCartRevision
          ) {
            ${cartFields}
          }
        }
      `
        : `
        mutation UpdateCartItemQuantity($eqModelId: Int!, $quantity: Int!) {
          updateCartItemQuantity(eqModelId: $eqModelId, quantity: $quantity) {
            ${cartFields}
          }
        }
      `,
      editGuard
        ? {
            eqModelId,
            quantity,
            expectedEditingBookingId: editGuard.expectedEditingBookingId,
            expectedEditingRevision: editGuard.expectedEditingRevision,
            expectedCartRevision: editGuard.expectedCartRevision ?? null,
          }
        : { eqModelId, quantity },
    );

    return mapCart(data.updateCartItemQuantity);
  },

  remove_cart_item: async (eqModelId: number, editGuard?: CartEditGuard) => {
    const data = await authenticatedGraphqlRequest<{
      removeCartItem: GraphqlCart;
    }>(
      editGuard
        ? `
        mutation RemoveCartItem(
          $eqModelId: Int!
          $expectedEditingBookingId: Int
          $expectedEditingRevision: Int
          $expectedCartRevision: Int
        ) {
          removeCartItem(
            eqModelId: $eqModelId
            expectedEditingBookingId: $expectedEditingBookingId
            expectedEditingRevision: $expectedEditingRevision
            expectedCartRevision: $expectedCartRevision
          ) {
            ${cartFields}
          }
        }
      `
        : `
        mutation RemoveCartItem($eqModelId: Int!) {
          removeCartItem(eqModelId: $eqModelId) {
            ${cartFields}
          }
        }
      `,
      editGuard
        ? {
            eqModelId,
            expectedEditingBookingId: editGuard.expectedEditingBookingId,
            expectedEditingRevision: editGuard.expectedEditingRevision,
            expectedCartRevision: editGuard.expectedCartRevision ?? null,
          }
        : { eqModelId },
    );

    return mapCart(data.removeCartItem);
  },

  clear_cart: async (editGuard?: CartEditGuard) => {
    await authenticatedGraphqlRequest<{ clearCart: boolean }>(
      editGuard
        ? `
        mutation ClearCart(
          $expectedEditingBookingId: Int
          $expectedEditingRevision: Int
          $expectedCartRevision: Int
        ) {
          clearCart(
            expectedEditingBookingId: $expectedEditingBookingId
            expectedEditingRevision: $expectedEditingRevision
            expectedCartRevision: $expectedCartRevision
          )
        }
      `
        : `
        mutation ClearCart {
          clearCart
        }
      `,
      editGuard
        ? {
            expectedEditingBookingId: editGuard.expectedEditingBookingId,
            expectedEditingRevision: editGuard.expectedEditingRevision,
            expectedCartRevision: editGuard.expectedCartRevision ?? null,
          }
        : undefined,
    );
  },

  // replaceCart confirms that an edit in progress may be discarded.
  add_booking_items_to_cart: async (
    bookingId: number,
    replaceCart = false,
    expectedCartRevision?: number | null,
  ) => {
    const hasCartRev =
      expectedCartRevision !== undefined && expectedCartRevision !== null;
    const data = await authenticatedGraphqlRequest<{
      addBookingItemsToCart: GraphqlCart;
    }>(
      hasCartRev
        ? `
        mutation AddBookingItemsToCart(
          $bookingId: Int!
          $replaceCart: Boolean!
          $expectedCartRevision: Int
        ) {
          addBookingItemsToCart(
            bookingId: $bookingId
            replaceCart: $replaceCart
            expectedCartRevision: $expectedCartRevision
          ) {
            ${cartFields}
          }
        }
      `
        : `
        mutation AddBookingItemsToCart($bookingId: Int!, $replaceCart: Boolean!) {
          addBookingItemsToCart(bookingId: $bookingId, replaceCart: $replaceCart) {
            ${cartFields}
          }
        }
      `,
      hasCartRev
        ? { bookingId, replaceCart, expectedCartRevision }
        : { bookingId, replaceCart },
    );

    return mapCart(data.addBookingItemsToCart);
  },

  // replaceCart confirms that the current cart may be replaced by the booking.
  prepare_booking_edit: async (
    bookingId: number,
    replaceCart = false,
    expectedCartRevision?: number | null,
  ) => {
    const hasCartRev =
      expectedCartRevision !== undefined && expectedCartRevision !== null;
    const data = await authenticatedGraphqlRequest<{
      prepareBookingEdit: GraphqlCart;
    }>(
      hasCartRev
        ? `
        mutation PrepareBookingEdit(
          $bookingId: Int!
          $replaceCart: Boolean!
          $expectedCartRevision: Int
        ) {
          prepareBookingEdit(
            bookingId: $bookingId
            replaceCart: $replaceCart
            expectedCartRevision: $expectedCartRevision
          ) {
            ${cartFields}
          }
        }
      `
        : `
        mutation PrepareBookingEdit($bookingId: Int!, $replaceCart: Boolean!) {
          prepareBookingEdit(bookingId: $bookingId, replaceCart: $replaceCart) {
            ${cartFields}
          }
        }
      `,
      hasCartRev
        ? { bookingId, replaceCart, expectedCartRevision }
        : { bookingId, replaceCart },
    );

    return mapCart(data.prepareBookingEdit);
  },

  apply_selections_to_cart: async (input: ApplySelectionsToCartInputDto) => {
    const hasCartRev =
      input.expectedCartRevision !== undefined &&
      input.expectedCartRevision !== null;
    const data = await authenticatedGraphqlRequest<{
      applySelectionsToCart: GraphqlCart;
    }>(
      `
        mutation ApplySelectionsToCart(
          $selections: [CartItemSelectionInput!]!
          $replaceCart: Boolean!
          $startTime: DateTime
          $endTime: DateTime
          $reason: String
          ${hasCartRev ? "$expectedCartRevision: Int" : ""}
        ) {
          applySelectionsToCart(
            selections: $selections
            replaceCart: $replaceCart
            startTime: $startTime
            endTime: $endTime
            reason: $reason
            ${hasCartRev ? "expectedCartRevision: $expectedCartRevision" : ""}
          ) {
            ${cartFields}
          }
        }
      `,
      {
        selections: input.selections,
        replaceCart: Boolean(input.replaceCart),
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        reason: input.reason ?? null,
        ...(hasCartRev
          ? { expectedCartRevision: input.expectedCartRevision }
          : {}),
      },
    );

    return mapCart(data.applySelectionsToCart);
  },

  create_booking_from_cart: async (expectedCartRevision?: number | null) => {
    const hasCartRev =
      expectedCartRevision !== undefined && expectedCartRevision !== null;
    const data = await authenticatedGraphqlRequest<{
      createBookingFromCart: GraphqlBooking;
    }>(
      hasCartRev
        ? `
        mutation CreateBookingFromCart($expectedCartRevision: Int) {
          createBookingFromCart(expectedCartRevision: $expectedCartRevision) {
            ${bookingFields}
          }
        }
      `
        : `
        mutation CreateBookingFromCart {
          createBookingFromCart {
            ${bookingFields}
          }
        }
      `,
      hasCartRev ? { expectedCartRevision } : undefined,
    );

    return mapBooking(data.createBookingFromCart);
  },

  update_booking_from_cart: async (
    bookingId: number,
    expectedRevision?: number | null,
    expectedCartRevision?: number | null,
  ) => {
    const hasCartRev =
      expectedCartRevision !== undefined && expectedCartRevision !== null;
    const data = await authenticatedGraphqlRequest<{
      updateBookingFromCart: GraphqlBooking;
    }>(
      hasCartRev
        ? `
        mutation UpdateBookingFromCart(
          $bookingId: Int!
          $expectedRevision: Int
          $expectedCartRevision: Int
        ) {
          updateBookingFromCart(
            bookingId: $bookingId
            expectedRevision: $expectedRevision
            expectedCartRevision: $expectedCartRevision
          ) {
            ${bookingFields}
          }
        }
      `
        : `
        mutation UpdateBookingFromCart($bookingId: Int!, $expectedRevision: Int) {
          updateBookingFromCart(bookingId: $bookingId, expectedRevision: $expectedRevision) {
            ${bookingFields}
          }
        }
      `,
      hasCartRev
        ? {
            bookingId,
            expectedRevision: expectedRevision ?? null,
            expectedCartRevision,
          }
        : { bookingId, expectedRevision: expectedRevision ?? null },
    );

    return mapBooking(data.updateBookingFromCart);
  },
};
