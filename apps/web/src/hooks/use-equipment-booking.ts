import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import type { EqModelResponseDto } from "@/app/models/equipment/equipment";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { cartApi } from "@/lib/cartApi";
import { studioDatetimeLocalToUtcIso } from "@/lib/dateFormat";
import { equipmentApi } from "@/lib/equipmentApi";
import { canBookEquipment } from "@/lib/roles";
import { getErrorMessage } from "@/lib/userFacingMessages";

export function useEquipmentBooking(
  catalog?: { id: number; itemsCount: number }[],
) {
  const router = useRouter();
  const { user } = useAuth();
  const {
    cart,
    cartDraft,
    isCartLoading,
    isCartUpdating,
    setItemSelection,
    updateQuantity,
  } = useCart();
  const [fetchedCounts, setCounts] = useState<Record<number, number>>({});
  const counts = useMemo(
    () =>
      catalog
        ? Object.fromEntries(
            catalog.map(({ id, itemsCount }) => [id, itemsCount]),
          )
        : fetchedCounts,
    [catalog, fetchedCounts],
  );
  const needsCounts = catalog === undefined;
  const [pickerModel, setPickerModel] = useState<EqModelResponseDto | null>(
    null,
  );
  const [pendingId, setPendingId] = useState<number | null>(null);
  const pending = useRef(false);
  const session = useRef(user);
  session.current = user;

  useEffect(() => {
    if (!needsCounts) return;
    let active = true;
    void equipmentApi.get_inventory_counts().then(
      (result) => {
        if (active) setCounts(result);
      },
      () => {
        /* A click can still fetch the model's current inventory. */
      },
    );
    return () => {
      active = false;
    };
  }, [needsCounts]);

  function isRemoval(modelId: number, count = counts[modelId]) {
    return count === 1 && Boolean(cart[modelId]?.selectedItemIds.length);
  }

  function getLabel(modelId: number, count = counts[modelId]) {
    if (pendingId === modelId) return "Сохранение…";
    if (count === 1) {
      return isRemoval(modelId, count) ? "Убрать из брони" : "В бронь";
    }
    return "Выбрать экземпляр";
  }

  function getCompactLabel(modelId: number) {
    const count = counts[modelId];
    if (pendingId === modelId || count === 1) return getLabel(modelId, count);
    const selected = cart[modelId]?.selectedItemIds.length ?? 0;
    return selected > 0 ? `Выбрано: ${selected}` : "Выбрать";
  }

  async function select(model: EqModelResponseDto, count = counts[model.id]) {
    if (!user) {
      const currentPath =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "/";
      router.push(
        currentPath && currentPath !== "/"
          ? `/login?next=${encodeURIComponent(currentPath)}`
          : "/login",
      );
      return;
    }
    if (!canBookEquipment(user.role)) {
      toast.error("Бронирование недоступно для вашего аккаунта");
      return;
    }
    if (pending.current || isCartLoading || isCartUpdating) return;
    if (count !== undefined && count !== 1) {
      setPickerModel(model);
      return;
    }

    pending.current = true;
    setPendingId(model.id);
    const actor = user;
    let removing = isRemoval(model.id, count);
    try {
      if (removing) {
        await updateQuantity(model.id, 0);
        toast.success("Удалено из брони");
        return;
      }
      const startIso = studioDatetimeLocalToUtcIso(cartDraft.startTime);
      const endIso = studioDatetimeLocalToUtcIso(cartDraft.endTime);
      const hasPeriod =
        startIso !== null &&
        endIso !== null &&
        Date.parse(startIso) < Date.parse(endIso);
      const options = await cartApi.get_equipment_options(
        model.id,
        hasPeriod ? startIso : null,
        hasPeriod ? endIso : null,
      );
      if (session.current !== actor) return;
      setCounts((previous) => ({ ...previous, [model.id]: options.length }));
      if (options.length !== 1) {
        setPickerModel(model);
        return;
      }
      const item = options[0];
      if (cart[model.id]?.selectedItemIds.includes(item.id)) {
        removing = true;
        await updateQuantity(model.id, 0);
        toast.success("Удалено из брони");
        return;
      }
      if (!item.operable || item.available === false) {
        const holder = item.conflicts?.[0]?.userName;
        toast.error(
          !item.operable
            ? "Экземпляр неисправен"
            : holder
              ? `Экземпляр занят в выбранный период (${holder})`
              : "Экземпляр занят в выбранный период",
        );
        if (item.operable && item.conflicts && item.conflicts.length > 0) {
          setPickerModel(model);
        }
        return;
      }
      await setItemSelection(model.id, [item.id]);
      toast.success("Добавлено в бронь");
    } catch (error) {
      if (session.current === actor)
        toast.error(
          getErrorMessage(
            error,
            removing
              ? "Не удалось удалить из брони"
              : "Не удалось добавить в бронь",
          ),
        );
    } finally {
      pending.current = false;
      setPendingId(null);
    }
  }

  return {
    isRemoval,
    getLabel,
    getCompactLabel,
    getCount: (modelId: number): number | undefined => counts[modelId],
    select,
    pickerModel,
    closePicker: () => setPickerModel(null),
    isBusy: isCartLoading || isCartUpdating || pendingId !== null,
  };
}
