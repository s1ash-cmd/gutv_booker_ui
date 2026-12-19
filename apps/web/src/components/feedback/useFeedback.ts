"use client";

import { useEffect, useRef, useState } from "react";
import {
  type Feedback,
  type FeedbackPage,
  feedbackApi,
} from "@/lib/feedbackApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

export function useFeedbackPage(
  load: ((cursor: number | null) => Promise<FeedbackPage>) | null,
) {
  const [page, setPage] = useState<FeedbackPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    if (!load) return;
    void revision;
    const current = ++generation.current;
    setError("");
    setLoading(true);
    setLoadingMore(false);
    void load(null).then(
      (result) => {
        if (generation.current === current) {
          setPage(result);
          setLoading(false);
        }
      },
      (failure: unknown) => {
        if (generation.current === current) {
          setError(getErrorMessage(failure, "Не удалось загрузить обращения"));
          setLoading(false);
        }
      },
    );
    return () => {
      generation.current++;
    };
  }, [load, revision]);

  async function loadMore() {
    if (!load || page?.nextCursor == null || loadingMore) return;
    const current = generation.current;
    setLoadingMore(true);
    setError("");
    try {
      const next = await load(page.nextCursor);
      if (generation.current === current)
        setPage({ ...next, items: [...page.items, ...next.items] });
    } catch (failure) {
      if (generation.current === current)
        setError(getErrorMessage(failure, "Не удалось загрузить обращения"));
    } finally {
      if (generation.current === current) setLoadingMore(false);
    }
  }

  return {
    page,
    error,
    loading,
    loadingMore,
    loadMore,
    reload: () => setRevision((value) => value + 1),
  };
}

export function useFeedbackDetail(
  scope: "my" | "admin",
  id: number | undefined,
) {
  const [item, setItem] = useState<Feedback | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (id === undefined) return;
    void revision;
    let active = true;
    setItem(null);
    setError("");
    void feedbackApi.detail(id, scope).then(
      (result) => {
        if (active) setItem(result);
      },
      (failure: unknown) => {
        if (active)
          setError(getErrorMessage(failure, "Не удалось открыть обращение"));
      },
    );
    return () => {
      active = false;
    };
  }, [id, scope, revision]);

  return {
    item: item?.id === id ? item : null,
    error,
    setItem,
    reload: () => setRevision((value) => value + 1),
  };
}
