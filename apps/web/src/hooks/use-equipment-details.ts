import { useCallback, useEffect, useRef, useState } from "react";
import type { DateRange } from "react-day-picker";
import type {
  EqItemResponseDto,
  EqModelResponseDto,
} from "@/app/models/equipment/equipment";
import {
  studioDateAndTimeToUtcIso,
  studioDatetimeLocalToUtcIso,
} from "@/lib/dateFormat";
import { type CatalogModel, equipmentApi } from "@/lib/equipmentApi";

function parseValidModelId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function useEquipmentDetails(modelId: string) {
  const initialId = parseValidModelId(modelId);
  const initialDetails =
    initialId !== null
      ? (equipmentApi.peek_details?.(initialId) ?? null)
      : null;
  const initialRecommendations =
    initialId !== null ? (equipmentApi.peek_recommendations?.() ?? null) : null;

  const [model, setModel] = useState<EqModelResponseDto | null>(
    () => initialDetails?.data.model ?? null,
  );
  const [allModels, setAllModels] = useState<CatalogModel[]>(
    () => initialRecommendations?.data ?? [],
  );
  const [items, setItems] = useState<EqItemResponseDto[]>(
    () => initialDetails?.data.items ?? [],
  );
  const [loading, setLoading] = useState(() => !initialDetails);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = parseValidModelId(modelId);
    if (id === null) {
      setModel(null);
      setAllModels([]);
      setItems([]);
      setError("Некорректный идентификатор оборудования");
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const cachedDetails = equipmentApi.peek_details?.(id) ?? null;
    const cachedRecommendations = equipmentApi.peek_recommendations?.() ?? null;

    setError(null);
    if (cachedDetails) {
      setModel(cachedDetails.data.model);
      setItems(cachedDetails.data.items);
      setLoading(false);
    } else {
      setModel(null);
      setItems([]);
      setLoading(true);
    }
    if (cachedRecommendations) {
      setAllModels(cachedRecommendations.data);
    } else {
      setAllModels([]);
    }

    async function loadData(validId: number) {
      try {
        const { model, items } = await equipmentApi.get_details(validId);
        if (!active) return;
        setModel(model);
        setItems(items);
      } catch (err) {
        if (!active) return;
        if (!cachedDetails) {
          setError(
            err instanceof Error ? err.message : "Ошибка загрузки оборудования",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    async function loadRecommendations() {
      try {
        const summaries = await equipmentApi.get_recommendations();
        if (active) setAllModels(summaries);
      } catch {
        // Recommendations are secondary and must never break the main equipment page.
      }
    }

    if (!cachedDetails?.fresh) void loadData(id);
    if (!cachedRecommendations?.fresh) void loadRecommendations();
    return () => {
      active = false;
    };
  }, [modelId]);

  return {
    model,
    setModel,
    allModels,
    setAllModels,
    items,
    setItems,
    loading,
    error,
  };
}

export type EquipmentAvailabilityPeriod = {
  startTime: string;
  endTime: string;
};

export function useEquipmentAvailability(modelId: string) {
  const [date, setDate] = useState<DateRange | undefined>();
  const [appliedDate, setAppliedDate] = useState<DateRange | undefined>();
  const [appliedPeriod, setAppliedPeriod] =
    useState<EquipmentAvailabilityPeriod | null>(null);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [rangeLoading, setRangeLoading] = useState(false);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [rangeAvailableItems, setRangeAvailableItems] = useState<
    EqItemResponseDto[] | null
  >(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const requestVersion = useRef(0);

  const handleClearRange = useCallback(() => {
    requestVersion.current += 1;
    setDate(undefined);
    setAppliedDate(undefined);
    setAppliedPeriod(null);
    setStartTime("09:00");
    setEndTime("18:00");
    setRangeLoading(false);
    setRangeError(null);
    setRangeAvailableItems(null);
    setShowDatePicker(false);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: A model change intentionally resets its period and invalidates its requests.
  useEffect(() => {
    // The keyed page also resets its admin dialogs on a model change.
    handleClearRange();
    return () => {
      requestVersion.current += 1;
    };
  }, [modelId, handleClearRange]);

  const checkPeriod = useCallback(
    async (
      period: EquipmentAvailabilityPeriod,
      options?: { closeDialog?: boolean },
    ) => {
      const version = ++requestVersion.current;
      setRangeLoading(false);
      const startIso = studioDatetimeLocalToUtcIso(period.startTime);
      const endIso = studioDatetimeLocalToUtcIso(period.endTime);
      if (!startIso || !endIso) {
        setRangeError("Укажите корректное время начала и окончания");
        return false;
      }
      if (Date.parse(startIso) >= Date.parse(endIso)) {
        setRangeError("Дата начала должна быть раньше даты окончания");
        return false;
      }

      try {
        setRangeLoading(true);
        setRangeError(null);
        const available = await equipmentApi.get_available_items_by_model(
          Number(modelId),
          startIso,
          endIso,
        );
        if (requestVersion.current !== version) return false;
        const nextRange: DateRange = {
          from: new Date(startIso),
          to: new Date(endIso),
        };
        setRangeAvailableItems(available);
        setDate(nextRange);
        setAppliedDate(nextRange);
        setAppliedPeriod(period);
        setStartTime(period.startTime.slice(11, 16));
        setEndTime(period.endTime.slice(11, 16));
        if (options?.closeDialog !== false) setShowDatePicker(false);
        return true;
      } catch (error) {
        if (requestVersion.current === version) {
          setRangeError(
            error instanceof Error
              ? error.message
              : "Ошибка при получении доступных экземпляров",
          );
        }
        return false;
      } finally {
        if (requestVersion.current === version) setRangeLoading(false);
      }
    },
    [modelId],
  );

  const handleConfirmDates = async () => {
    // A new confirmation invalidates an older request even when validation fails.
    const version = ++requestVersion.current;
    setRangeLoading(false);
    if (!date?.from || !date?.to) {
      setRangeError("Выберите дату начала и окончания");
      return;
    }

    const startIso = studioDateAndTimeToUtcIso(date.from, startTime);
    const endIso = studioDateAndTimeToUtcIso(date.to, endTime);
    if (!startIso || !endIso) {
      setRangeError("Укажите корректное время начала и окончания");
      return;
    }
    if (Date.parse(startIso) >= Date.parse(endIso)) {
      setRangeError("Дата начала должна быть раньше даты окончания");
      return;
    }

    try {
      setRangeLoading(true);
      setRangeError(null);
      const available = await equipmentApi.get_available_items_by_model(
        Number(modelId),
        startIso,
        endIso,
      );
      if (requestVersion.current !== version) return;
      setRangeAvailableItems(available);
      setAppliedDate(date);
      setShowDatePicker(false);
    } catch (error) {
      if (requestVersion.current === version) {
        setRangeError(
          error instanceof Error
            ? error.message
            : "Ошибка при получении доступных экземпляров",
        );
      }
    } finally {
      if (requestVersion.current === version) setRangeLoading(false);
    }
  };

  return {
    date,
    setDate,
    appliedDate,
    appliedPeriod,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    rangeLoading,
    rangeError,
    setRangeError,
    rangeAvailableItems,
    setRangeAvailableItems,
    showDatePicker,
    setShowDatePicker,
    checkPeriod,
    handleConfirmDates,
    handleClearRange,
  };
}
