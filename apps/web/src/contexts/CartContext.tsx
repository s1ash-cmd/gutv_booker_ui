"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { authApi } from "@/lib/authApi";
import { cartApi } from "@/lib/cartApi";
import {
  type CartCoreState,
  type CartDraft,
  createCartStore,
} from "@/lib/cartStore";
import { canBookEquipment } from "@/lib/roles";
import { useAuth } from "./AuthContext";

type CartStore = ReturnType<typeof createCartStore>;
type CartActions = Omit<
  CartStore,
  | "getSnapshot"
  | "getServerSnapshot"
  | "subscribe"
  | "getCoreSnapshot"
  | "getCoreServerSnapshot"
  | "subscribeCore"
  | "getDraftSnapshot"
  | "getDraftServerSnapshot"
  | "subscribeDraft"
  | "flushDraft"
  | "syncSession"
  | "updateCartDraft"
>;

type CartCoreContextType = CartCoreState &
  CartActions & {
    getTotalItems(): number;
    getCartItems(): CartCoreState["cart"][number][];
  };

type CartDraftContextType = {
  cartDraft: CartDraft;
  updateCartDraft: CartStore["updateCartDraft"];
};

type CartContextType = CartCoreContextType & CartDraftContextType;

const CartCoreContext = createContext<CartCoreContextType | undefined>(
  undefined,
);
const CartDraftContext = createContext<CartDraftContextType | undefined>(
  undefined,
);

function CartCoreBridge({
  store,
  children,
}: {
  store: CartStore;
  children: ReactNode;
}) {
  const coreState = useSyncExternalStore(
    store.subscribeCore,
    store.getCoreSnapshot,
    store.getCoreServerSnapshot,
  );

  const cartItems = useMemo(
    () => Object.values(coreState.cart),
    [coreState.cart],
  );
  const totalItems = useMemo(
    () =>
      cartItems.reduce((total, item) => total + item.selectedItemIds.length, 0),
    [cartItems],
  );
  const getTotalItems = useCallback(() => totalItems, [totalItems]);
  const getCartItems = useCallback(() => cartItems, [cartItems]);

  const value = useMemo<CartCoreContextType>(
    () => ({
      ...coreState,
      refreshCart: store.refreshCart,
      addToCart: store.addToCart,
      removeFromCart: store.removeFromCart,
      updateQuantity: store.updateQuantity,
      setItemSelection: store.setItemSelection,
      clearCart: store.clearCart,
      resolveDraftConflictKeepRemote: store.resolveDraftConflictKeepRemote,
      resolveDraftConflictApplyLocal: store.resolveDraftConflictApplyLocal,
      addBookingItemsToCart: store.addBookingItemsToCart,
      prepareBookingEdit: store.prepareBookingEdit,
      setCartDetails: store.setCartDetails,
      createBookingFromCart: store.createBookingFromCart,
      updateBookingFromCart: store.updateBookingFromCart,
      submitBookingFromCart: store.submitBookingFromCart,
      getTotalItems,
      getCartItems,
    }),
    [coreState, store, getTotalItems, getCartItems],
  );

  return (
    <CartCoreContext.Provider value={value}>
      {children}
    </CartCoreContext.Provider>
  );
}

function CartDraftBridge({
  store,
  children,
}: {
  store: CartStore;
  children: ReactNode;
}) {
  const cartDraft = useSyncExternalStore(
    store.subscribeDraft,
    store.getDraftSnapshot,
    store.getDraftServerSnapshot,
  );

  const value = useMemo<CartDraftContextType>(
    () => ({
      cartDraft,
      updateCartDraft: store.updateCartDraft,
    }),
    [cartDraft, store.updateCartDraft],
  );

  return (
    <CartDraftContext.Provider value={value}>
      {children}
    </CartDraftContext.Provider>
  );
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, isAuth, isLoading: isAuthLoading } = useAuth();
  const authRef = useRef({ user, isAuth, isAuthLoading });

  useLayoutEffect(() => {
    authRef.current = { user, isAuth, isAuthLoading };
  }, [user, isAuth, isAuthLoading]);

  const [store] = useState<CartStore>(() =>
    createCartStore(cartApi, {
      getSessionKey: () => {
        const auth = authRef.current;
        if (
          typeof window === "undefined" ||
          auth.isAuthLoading ||
          !auth.isAuth ||
          !auth.user ||
          !canBookEquipment(auth.user.role)
        )
          return null;
        const session = authApi.readSession();
        if (!session.signedIn) return null;
        return `${auth.user.id}:${session.sessionId ?? "legacy"}:${auth.user.role}`;
      },
      getDraftStorage: () =>
        typeof window === "undefined" ? undefined : window.sessionStorage,
    }),
  );

  useEffect(() => {
    store.syncSession();
    if (isAuthLoading || !isAuth || !user?.id || !canBookEquipment(user?.role))
      return;
    void store.refreshCart().catch((error: unknown) => {
      console.error("Ошибка загрузки корзины:", error);
    });
  }, [store, isAuthLoading, isAuth, user?.id, user?.role]);

  useEffect(() => {
    const flush = () => store.flushDraft();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      store.flushDraft();
    };
  }, [store]);

  return (
    <CartCoreBridge store={store}>
      <CartDraftBridge store={store}>{children}</CartDraftBridge>
    </CartCoreBridge>
  );
}

/** Subscribes only to cart items/status/actions — does not re-render on draft form keystrokes. */
export function useCartCore() {
  const context = useContext(CartCoreContext);
  if (context === undefined)
    throw new Error("useCartCore must be used within a CartProvider");
  return context;
}

/** Subscribes only to the cart form draft fields. */
export function useCartDraft() {
  const context = useContext(CartDraftContext);
  if (context === undefined)
    throw new Error("useCartDraft must be used within a CartProvider");
  return context;
}

export function useCart(): CartContextType {
  const core = useCartCore();
  const draft = useCartDraft();
  return useMemo(() => ({ ...core, ...draft }), [core, draft]);
}
