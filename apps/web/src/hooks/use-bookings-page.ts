"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type BookingPage, bookingApi } from "@/lib/bookingApi";

export function useBookingsPage(
  scope: "all" | "my",
  config?: { splitPending?: boolean; initialStatus?: string },
) {
  const splitPending = config?.splitPending === true;
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState({
    page: 1,
    search: "",
    status: config?.initialStatus ?? "all",
    oldestFirst: false,
  });
  const [result, setResult] = useState<BookingPage>({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 30,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latestRequestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchQuery.trim();
      setFilters((current) =>
        current.search === search ? current : { ...current, search, page: 1 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadBookings = useCallback(async () => {
    const requestId = ++latestRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const excludePending =
        splitPending &&
        scope === "all" &&
        filters.status === "all" &&
        !filters.search.trim();
      const requestOptions = excludePending
        ? { ...filters, excludePending: true }
        : filters;
      const data = await bookingApi.get_page(scope, requestOptions);
      if (requestId === latestRequestId.current) setResult(data);
    } catch (err: unknown) {
      if (requestId !== latestRequestId.current) return;
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось загрузить бронирования. Попробуйте позже.",
      );
      setResult({ items: [], totalCount: 0, page: 1, pageSize: 30 });
    } finally {
      if (requestId === latestRequestId.current) setLoading(false);
    }
  }, [scope, filters, splitPending]);

  useEffect(() => {
    void loadBookings();
    return () => {
      latestRequestId.current++;
    };
  }, [loadBookings]);

  function setSelectedStatus(status: string) {
    setFilters((current) => {
      if (current.status === status && current.page === 1) return current;
      setLoading(true);
      return { ...current, status, page: 1 };
    });
  }

  function setSortOrder(sortOrder: "createdDesc" | "createdAsc") {
    const oldestFirst = sortOrder === "createdAsc";
    setFilters((current) => {
      if (current.oldestFirst === oldestFirst && current.page === 1)
        return current;
      setLoading(true);
      return {
        ...current,
        oldestFirst,
        page: 1,
      };
    });
  }

  function setPage(page: number) {
    setFilters((current) => {
      if (current.page === page) return current;
      setLoading(true);
      return { ...current, page };
    });
  }

  function clearFilters() {
    setLoading(true);
    setSearchQuery("");
    setFilters({ page: 1, search: "", status: "all", oldestFirst: false });
    setError(null);
  }

  return {
    ...result,
    loading: loading || searchQuery.trim() !== filters.search,
    error,
    searchQuery,
    setSearchQuery,
    selectedStatus: filters.status,
    setSelectedStatus,
    sortOrder: filters.oldestFirst ? "createdAsc" : "createdDesc",
    setSortOrder,
    setPage,
    clearFilters,
    loadBookings,
  };
}
