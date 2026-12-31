import type { BookingResponseDto } from "../app/models/booking/booking";
import type {
  ApplySelectionsToCartInputDto,
  CartDetailsDto,
  CartResponseDto,
  UpdateCartDetailsDto,
} from "../app/models/cart/cart";
import type { EqModelResponseDto } from "../app/models/equipment/equipment";
import { utcIsoToStudioDatetimeLocal } from "./dateFormat";

export type CartDraft = {
  reason: string;
  startTime: string;
  endTime: string;
  comment: string;
};

export type CartItem = {
  model: EqModelResponseDto;
  quantity: number;
  selectedItemIds: number[];
};

export type CartDraftConflict = {
  localDraft: CartDraft;
  localDirtyFields: (keyof CartDraft)[];
  localEditingBookingId: number | null;
  localEditingBookingRevision: number | null;
  remoteEditingBookingId: number | null;
  remoteEditingBookingRevision: number | null;
};

export type CartState = {
  cart: Record<number, CartItem>;
  cartDetails: CartDetailsDto;
  cartDraft: CartDraft;
  draftConflict: CartDraftConflict | null;
  cartRevision: number | null;
  editingBookingId: number | null;
  editingBookingRevision: number | null;
  isCartLoading: boolean;
  isCartUpdating: boolean;
  cartError: string | null;
};

export type CartCoreState = Omit<CartState, "cartDraft">;

export type CartEditGuard = {
  expectedEditingBookingId: number | null;
  expectedEditingRevision: number | null;
  expectedCartRevision?: number | null;
};

type CartApi = {
  get_my_cart(): Promise<CartResponseDto>;
  add_cart_item(
    modelId: number,
    selectedItemId?: number,
    editGuard?: CartEditGuard,
  ): Promise<CartResponseDto>;
  set_cart_item_selection(
    modelId: number,
    selectedItemIds: number[],
    editGuard?: CartEditGuard,
  ): Promise<CartResponseDto>;
  update_cart_item_quantity(
    modelId: number,
    quantity: number,
    editGuard?: CartEditGuard,
  ): Promise<CartResponseDto>;
  remove_cart_item(
    modelId: number,
    editGuard?: CartEditGuard,
  ): Promise<CartResponseDto>;
  clear_cart(editGuard?: CartEditGuard): Promise<void>;
  add_booking_items_to_cart(
    bookingId: number,
    replaceCart?: boolean,
    expectedCartRevision?: number | null,
  ): Promise<CartResponseDto>;
  prepare_booking_edit(
    bookingId: number,
    replaceCart?: boolean,
    expectedCartRevision?: number | null,
  ): Promise<CartResponseDto>;
  apply_selections_to_cart?(
    input: ApplySelectionsToCartInputDto,
  ): Promise<CartResponseDto>;
  set_cart_details(
    details: UpdateCartDetailsDto,
    editGuard?: CartEditGuard,
  ): Promise<CartResponseDto>;
  create_booking_from_cart(
    expectedCartRevision?: number | null,
  ): Promise<BookingResponseDto>;
  update_booking_from_cart(
    bookingId: number,
    expectedRevision?: number | null,
    expectedCartRevision?: number | null,
  ): Promise<BookingResponseDto>;
};

function createBookingChangedError(
  message = "Бронирование или черновик изменились в другой вкладке. Обновите страницу или загрузите актуальную версию.",
) {
  const error = new Error(message) as Error & {
    details?: Array<{ message: string; extensions?: { code?: string } }>;
  };
  error.details = [{ message, extensions: { code: "BOOKING_CHANGED" } }];
  return error;
}

type CartStoreOptions = {
  getSessionKey(): string | null;
  getDraftStorage?():
    | Pick<Storage, "getItem" | "setItem" | "removeItem">
    | undefined;
};

const draftFields = ["reason", "startTime", "endTime", "comment"] as const;
const emptyDraft: CartDraft = {
  reason: "",
  startTime: "",
  endTime: "",
  comment: "",
};
const emptyDetails: CartDetailsDto = {
  reason: "",
  startTime: null,
  endTime: null,
  comment: null,
};

function emptyState(isCartLoading: boolean): CartState {
  return {
    cart: {},
    cartDetails: { ...emptyDetails },
    cartDraft: { ...emptyDraft },
    draftConflict: null,
    cartRevision: null,
    editingBookingId: null,
    editingBookingRevision: null,
    isCartLoading,
    isCartUpdating: false,
    cartError: null,
  };
}

function isValidOptionalPositiveInt(value: unknown): value is number | null {
  return value === null || (Number.isInteger(value) && Number(value) > 0);
}

function isValidDraft(value: unknown): value is CartDraft {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return draftFields.every((field) => typeof record[field] === "string");
}

function parseSavedDraftConflict(value: unknown): CartDraftConflict | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    !isValidDraft(candidate.localDraft) ||
    !Array.isArray(candidate.localDirtyFields) ||
    !isValidOptionalPositiveInt(candidate.localEditingBookingId) ||
    !isValidOptionalPositiveInt(candidate.localEditingBookingRevision) ||
    !isValidOptionalPositiveInt(candidate.remoteEditingBookingId) ||
    !isValidOptionalPositiveInt(candidate.remoteEditingBookingRevision)
  ) {
    return null;
  }
  const dirtyList = candidate.localDirtyFields;
  const localDirtyFields = draftFields.filter((field) =>
    dirtyList.includes(field),
  );
  if (localDirtyFields.length === 0) return null;
  return {
    localDraft: { ...candidate.localDraft },
    localDirtyFields,
    localEditingBookingId: candidate.localEditingBookingId,
    localEditingBookingRevision: candidate.localEditingBookingRevision,
    remoteEditingBookingId: candidate.remoteEditingBookingId,
    remoteEditingBookingRevision: candidate.remoteEditingBookingRevision,
  };
}

const toDatetimeLocal = utcIsoToStudioDatetimeLocal;

class CartSessionChangedError extends Error {
  constructor() {
    super("Сессия корзины изменилась. Повторите действие");
    this.name = "SessionChangedError";
  }
}

export function createCartStore(api: CartApi, options: CartStoreOptions) {
  let state = emptyState(true);
  const serverSnapshot = state;
  let coreState: CartCoreState = toCoreState(state);
  const serverCoreSnapshot = coreState;
  const serverDraftSnapshot = state.cartDraft;
  let sessionKey: string | null = null;
  let didSyncSession = false;
  let generation = 0;
  let pending = 0;
  let pendingReads = 0;
  let queue: Promise<unknown> = Promise.resolve();
  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  const dirtyFields = new Set<keyof CartDraft>();
  const listeners = new Set<() => void>();
  const coreListeners = new Set<() => void>();
  const draftListeners = new Set<() => void>();

  function toCoreState(full: CartState): CartCoreState {
    const { cartDraft: _ignored, ...core } = full;
    return core;
  }

  function publish(next: CartState, notifyCore = true, notifyDraft = true) {
    state = next;
    if (notifyCore) {
      coreState = toCoreState(next);
      for (const listener of coreListeners) listener();
    }
    if (notifyDraft) {
      for (const listener of draftListeners) listener();
    }
    for (const listener of listeners) listener();
  }

  function storageKey() {
    return `gutv-booker:cart-draft:${sessionKey}`;
  }

  function cancelScheduledPersist() {
    if (persistTimer !== null) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
  }

  function persistDraft(remove = false) {
    cancelScheduledPersist();
    if (!sessionKey) return;
    try {
      const storage = options.getDraftStorage?.();
      if (remove) storage?.removeItem(storageKey());
      else
        storage?.setItem(
          storageKey(),
          JSON.stringify({
            sessionKey,
            draft: state.cartDraft,
            dirtyFields: [...dirtyFields],
            editingBookingId: state.editingBookingId,
            editingBookingRevision: state.editingBookingRevision,
            draftConflict: state.draftConflict,
          }),
        );
    } catch {
      // Storage may be disabled or full; the in-memory draft remains available.
    }
  }

  function schedulePersistDraft() {
    if (!sessionKey) return;
    cancelScheduledPersist();
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistDraft(false);
    }, 150);
  }

  function flushDraft() {
    if (persistTimer !== null) {
      persistDraft(false);
    }
  }

  function syncSession() {
    const current = options.getSessionKey();
    if (didSyncSession && current === sessionKey) return;
    cancelScheduledPersist();
    const previousKey = sessionKey;
    if (previousKey && previousKey !== current) {
      try {
        options
          .getDraftStorage?.()
          ?.removeItem(`gutv-booker:cart-draft:${previousKey}`);
      } catch {
        // Ignore storage errors while clearing stale session drafts.
      }
    }
    didSyncSession = true;
    sessionKey = current;
    generation++;
    pending = 0;
    pendingReads = 0;
    queue = Promise.resolve();
    dirtyFields.clear();
    let next = emptyState(Boolean(current));
    if (current) {
      try {
        const saved = JSON.parse(
          options.getDraftStorage?.()?.getItem(storageKey()) ?? "null",
        ) as {
          sessionKey?: string;
          draft?: Partial<CartDraft>;
          dirtyFields?: unknown;
          editingBookingId?: unknown;
          editingBookingRevision?: unknown;
          draftConflict?: unknown;
        } | null;
        if (
          saved?.sessionKey === current &&
          isValidDraft(saved.draft) &&
          Array.isArray(saved.dirtyFields) &&
          isValidOptionalPositiveInt(saved.editingBookingId) &&
          (saved.editingBookingRevision === undefined ||
            isValidOptionalPositiveInt(saved.editingBookingRevision))
        ) {
          for (const field of draftFields) {
            if (saved.dirtyFields.includes(field)) dirtyFields.add(field);
          }
          next = {
            ...next,
            cartDraft: { ...saved.draft },
            editingBookingId: saved.editingBookingId,
            editingBookingRevision:
              saved.editingBookingRevision === undefined
                ? null
                : saved.editingBookingRevision,
            draftConflict: parseSavedDraftConflict(saved.draftConflict),
          };
        }
      } catch {
        // Invalid persisted drafts never prevent loading the server cart.
      }
    }
    publish(next);
  }

  function enqueue<T>(
    operation: (checkSession: () => void) => Promise<T>,
    read = false,
  ): Promise<T> {
    syncSession();
    const expectedKey = sessionKey;
    const expectedGeneration = generation;
    if (!expectedKey)
      return Promise.reject(
        new Error("Для работы с корзиной войдите в аккаунт"),
      );
    const checkSession = () => {
      if (
        expectedGeneration !== generation ||
        expectedKey !== sessionKey ||
        options.getSessionKey() !== expectedKey
      ) {
        throw new CartSessionChangedError();
      }
    };
    pending++;
    if (read) pendingReads++;
    publish({
      ...state,
      isCartUpdating: true,
      isCartLoading: pendingReads > 0,
      ...(read ? { cartError: null } : {}),
    });
    const result = queue.then(async () => {
      checkSession();
      try {
        return await operation(checkSession);
      } catch (error) {
        checkSession();
        if (read) {
          const message =
            error instanceof Error && error.message
              ? error.message
              : "Не удалось загрузить корзину";
          publish({ ...state, cartError: message });
        }
        throw error;
      }
    });
    // Each caller sees its own failure, while later jobs can still run.
    queue = result.catch(() => undefined);
    return result.finally(() => {
      if (expectedGeneration === generation && expectedKey === sessionKey) {
        pending--;
        if (read) pendingReads--;
        publish({
          ...state,
          isCartUpdating: pending > 0,
          isCartLoading: pendingReads > 0,
        });
      }
    });
  }

  function applyCart(remote: CartResponseDto, resetDraft = false) {
    const nextEditingRevision =
      remote.editingBookingRevision !== undefined
        ? remote.editingBookingRevision
        : remote.editingBookingId === state.editingBookingId
          ? state.editingBookingRevision
          : null;

    const remoteDraft: CartDraft = {
      reason: remote.reason,
      startTime: toDatetimeLocal(remote.startTime),
      endTime: toDatetimeLocal(remote.endTime),
      comment: remote.comment ?? "",
    };

    let nextDraftConflict: CartDraftConflict | null = resetDraft
      ? null
      : state.draftConflict
        ? {
            ...state.draftConflict,
            remoteEditingBookingId: remote.editingBookingId,
            remoteEditingBookingRevision: nextEditingRevision,
          }
        : null;

    if (resetDraft) {
      dirtyFields.clear();
    } else if (nextDraftConflict !== null) {
      // Never replace an unresolved draft conflict with later edits or server updates.
      dirtyFields.clear();
    } else if (dirtyFields.size > 0) {
      const modeMismatch = remote.editingBookingId !== state.editingBookingId;
      const editRevisionMismatch =
        state.editingBookingId !== null &&
        remote.editingBookingRevision !== undefined &&
        (state.editingBookingRevision === null ||
          state.editingBookingRevision !== remote.editingBookingRevision);

      if (modeMismatch || editRevisionMismatch) {
        // Never silently blend stale/unknown-version local edits into a different
        // server mode or revision, and never silently discard them either.
        nextDraftConflict = {
          localDraft: { ...state.cartDraft },
          localDirtyFields: [...dirtyFields],
          localEditingBookingId: state.editingBookingId,
          localEditingBookingRevision: state.editingBookingRevision,
          remoteEditingBookingId: remote.editingBookingId,
          remoteEditingBookingRevision: nextEditingRevision,
        };
        dirtyFields.clear();
      } else {
        for (const field of dirtyFields)
          remoteDraft[field] = state.cartDraft[field];
      }
    }

    publish({
      ...state,
      cart: Object.fromEntries(
        remote.items.map((item) => [
          item.model.id,
          {
            model: item.model,
            quantity: item.quantity,
            selectedItemIds: item.selectedItemIds ?? [],
          },
        ]),
      ),
      cartDetails: {
        reason: remote.reason,
        startTime: remote.startTime,
        endTime: remote.endTime,
        comment: remote.comment,
      },
      cartDraft: remoteDraft,
      draftConflict: nextDraftConflict,
      cartRevision:
        remote.revision !== undefined ? remote.revision : state.cartRevision,
      editingBookingId: remote.editingBookingId,
      editingBookingRevision: nextEditingRevision,
      cartError: null,
    });
    persistDraft(resetDraft);
  }

  function resetCart() {
    dirtyFields.clear();
    publish({
      ...emptyState(state.isCartLoading),
      isCartUpdating: state.isCartUpdating,
    });
    persistDraft(true);
  }

  function remoteCartOperation(
    request: () => Promise<CartResponseDto>,
    resetDraft = false,
    read = false,
  ) {
    return enqueue(async (check) => {
      const remote = await request();
      check();
      applyCart(remote, resetDraft);
    }, read);
  }

  function currentEditGuard(): CartEditGuard {
    return {
      expectedEditingBookingId: state.editingBookingId,
      expectedEditingRevision:
        state.editingBookingId === null ? null : state.editingBookingRevision,
      ...(state.cartRevision !== null
        ? { expectedCartRevision: state.cartRevision }
        : {}),
    };
  }

  async function checkout(
    check: () => void,
    bookingId?: number | null,
    expectedRevision?: number | null,
    expectedCartRevision?: number | null,
  ) {
    const revisionToSend =
      expectedRevision !== undefined
        ? expectedRevision
        : state.editingBookingRevision;
    const cartRevisionToSend =
      expectedCartRevision !== undefined
        ? expectedCartRevision
        : state.cartRevision;
    const booking = bookingId
      ? cartRevisionToSend !== null
        ? await api.update_booking_from_cart(
            bookingId,
            revisionToSend,
            cartRevisionToSend,
          )
        : await api.update_booking_from_cart(bookingId, revisionToSend)
      : cartRevisionToSend !== null
        ? await api.create_booking_from_cart(cartRevisionToSend)
        : await api.create_booking_from_cart();
    check();
    resetCart();
    return booking;
  }

  return {
    getSnapshot: () => state,
    getServerSnapshot: () => serverSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getCoreSnapshot: () => coreState,
    getCoreServerSnapshot: () => serverCoreSnapshot,
    subscribeCore(listener: () => void) {
      coreListeners.add(listener);
      return () => {
        coreListeners.delete(listener);
      };
    },
    getDraftSnapshot: () => state.cartDraft,
    getDraftServerSnapshot: () => serverDraftSnapshot,
    subscribeDraft(listener: () => void) {
      draftListeners.add(listener);
      return () => {
        draftListeners.delete(listener);
      };
    },
    flushDraft,
    syncSession,
    updateCartDraft(patch: Partial<CartDraft>) {
      syncSession();
      if (!sessionKey)
        throw new Error("Для работы с корзиной войдите в аккаунт");
      if (state.draftConflict) {
        // Block edits while an unresolved draft conflict exists so initial preserved
        // edits cannot be overwritten by a subsequent conflict.
        return;
      }
      for (const field of draftFields) {
        if (patch[field] !== undefined) dirtyFields.add(field);
      }
      // Notify only draft subscribers (not core consumers like Header/catalog)
      // and debounce sessionStorage writes so keystrokes never block the main thread.
      publish(
        { ...state, cartDraft: { ...state.cartDraft, ...patch } },
        false,
        true,
      );
      schedulePersistDraft();
    },
    refreshCart: () =>
      remoteCartOperation(() => api.get_my_cart(), false, true),
    addToCart: (model: EqModelResponseDto, selectedItemId?: number) =>
      remoteCartOperation(() =>
        api.add_cart_item(model.id, selectedItemId, currentEditGuard()),
      ),
    setItemSelection: (modelId: number, selectedItemIds: number[]) =>
      remoteCartOperation(() =>
        api.set_cart_item_selection(
          modelId,
          [...selectedItemIds],
          currentEditGuard(),
        ),
      ),
    removeFromCart(modelId: number) {
      return enqueue(async (check) => {
        const item = state.cart[modelId];
        if (!item) return;
        const guard = currentEditGuard();
        const remote =
          item.quantity > 1
            ? await api.update_cart_item_quantity(
                modelId,
                item.quantity - 1,
                guard,
              )
            : await api.remove_cart_item(modelId, guard);
        check();
        applyCart(remote);
      });
    },
    updateQuantity: (modelId: number, quantity: number) =>
      remoteCartOperation(() => {
        const guard = currentEditGuard();
        return quantity <= 0
          ? api.remove_cart_item(modelId, guard)
          : api.update_cart_item_quantity(modelId, quantity, guard);
      }),
    clearCart: (force = false) =>
      enqueue(async (check) => {
        await api.clear_cart(force ? undefined : currentEditGuard());
        check();
        resetCart();
      }),
    resolveDraftConflictKeepRemote() {
      syncSession();
      if (!state.draftConflict) return;
      publish({ ...state, draftConflict: null }, true, false);
      persistDraft(false);
    },
    resolveDraftConflictApplyLocal() {
      syncSession();
      const conflict = state.draftConflict;
      if (!conflict) return;
      const mergedDraft: CartDraft = { ...state.cartDraft };
      for (const field of conflict.localDirtyFields) {
        mergedDraft[field] = conflict.localDraft[field];
        dirtyFields.add(field);
      }
      publish(
        { ...state, cartDraft: mergedDraft, draftConflict: null },
        true,
        true,
      );
      persistDraft(false);
    },
    addBookingItemsToCart: (bookingId: number, replaceCart = false) =>
      remoteCartOperation(
        () =>
          state.cartRevision !== null
            ? api.add_booking_items_to_cart(
                bookingId,
                replaceCart,
                state.cartRevision,
              )
            : api.add_booking_items_to_cart(bookingId, replaceCart),
        replaceCart,
      ),
    prepareBookingEdit: (bookingId: number, replaceCart = false) =>
      remoteCartOperation(
        () =>
          state.cartRevision !== null
            ? api.prepare_booking_edit(
                bookingId,
                replaceCart,
                state.cartRevision,
              )
            : api.prepare_booking_edit(bookingId, replaceCart),
        true,
      ),
    applySelectionsToCart: (input: ApplySelectionsToCartInputDto) =>
      enqueue(async (check) => {
        if (!api.apply_selections_to_cart) {
          throw new Error("Применение комплекта не поддерживается");
        }
        const remote = await api.apply_selections_to_cart({
          ...input,
          ...(state.cartRevision !== null
            ? { expectedCartRevision: state.cartRevision }
            : {}),
        });
        check();
        const replaceCart = Boolean(input.replaceCart);
        if (!replaceCart) {
          if (input.startTime && input.endTime) {
            dirtyFields.delete("startTime");
            dirtyFields.delete("endTime");
          }
          if (input.reason?.trim() && !state.cartDraft.reason.trim()) {
            dirtyFields.delete("reason");
          }
        }
        applyCart(remote, replaceCart);
      }),
    setCartDetails: (details: UpdateCartDetailsDto) =>
      remoteCartOperation(() =>
        api.set_cart_details(details, currentEditGuard()),
      ),
    createBookingFromCart: () =>
      enqueue((check) => checkout(check, null, null, state.cartRevision)),
    updateBookingFromCart: (bookingId: number) =>
      enqueue((check) =>
        checkout(
          check,
          bookingId,
          state.editingBookingRevision,
          state.cartRevision,
        ),
      ),
    submitBookingFromCart: (
      details: UpdateCartDetailsDto,
      bookingId?: number | null,
    ) =>
      enqueue(async (check) => {
        if (state.draftConflict) {
          throw createBookingChangedError(
            "Обнаружен конфликт черновика с актуальной версией на сервере. Сначала выберите, оставить актуальную версию или перенести локальные правки.",
          );
        }
        const expectedBookingId = bookingId ?? null;
        if (expectedBookingId !== state.editingBookingId)
          throw new Error("Режим бронирования изменился. Обновите корзину");
        // Capture this tab's expected mode, booking revision, and cart revision BEFORE
        // saving details so concurrent equipment/draft changes in another tab cannot merge.
        const expectedRevision =
          expectedBookingId === null ? null : state.editingBookingRevision;
        const expectedCartRevision = state.cartRevision;
        const editGuard: CartEditGuard = {
          expectedEditingBookingId: expectedBookingId,
          expectedEditingRevision: expectedRevision,
          ...(expectedCartRevision !== null ? { expectedCartRevision } : {}),
        };
        const remote = await api.set_cart_details(details, editGuard);
        check();
        if (
          remote.editingBookingId !== expectedBookingId ||
          (expectedBookingId !== null &&
            remote.editingBookingRevision !== undefined &&
            remote.editingBookingRevision !== expectedRevision)
        ) {
          throw createBookingChangedError();
        }
        const checkoutCartRevision =
          remote.revision !== undefined
            ? remote.revision
            : expectedCartRevision;
        applyCart(remote);
        return checkout(
          check,
          expectedBookingId,
          expectedRevision,
          checkoutCartRevision,
        );
      }),
  };
}
