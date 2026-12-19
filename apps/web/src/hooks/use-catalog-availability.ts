import { useEffect, useState } from "react";
import { studioDatetimeLocalToUtcIso } from "@/lib/dateFormat";
import { equipmentApi } from "@/lib/equipmentApi";

export type CatalogPeriod = { startTime: string; endTime: string };

export function catalogInterval({ startTime, endTime }: CatalogPeriod) {
  const start = studioDatetimeLocalToUtcIso(startTime);
  const end = studioDatetimeLocalToUtcIso(endTime);
  return start && end && start < end ? { start, end } : null;
}

export function useCatalogAvailability(
  period: CatalogPeriod,
  userId: string | undefined,
  editingBookingId: number | null,
) {
  const interval = catalogInterval(period);
  const start = interval?.start;
  const end = interval?.end;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    counts: Map<number, number> | null;
  }>();
  const key = JSON.stringify([userId, editingBookingId, start, end, revision]);
  const counts = result?.key === key ? result.counts : undefined;

  useEffect(() => {
    if (!start || !end) return;
    let active = true;
    const check = () => {
      equipmentApi.get_availability_counts(start, end).then(
        (counts) => {
          if (active) setResult({ key, counts });
        },
        () => {
          if (active) setResult({ key, counts: null });
        },
      );
    };
    check();
    window.addEventListener("focus", check);
    return () => {
      active = false;
      window.removeEventListener("focus", check);
    };
  }, [start, end, key]);

  return {
    interval,
    counts,
    checking: !!interval && counts === undefined,
    retry: () => setRevision((value) => value + 1),
  };
}
