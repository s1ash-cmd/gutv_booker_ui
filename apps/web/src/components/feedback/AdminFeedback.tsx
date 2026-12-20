"use client";

import { ArrowLeft, ChevronRight, Paperclip, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  type Feedback,
  type FeedbackKind,
  type FeedbackStatus,
  feedbackApi,
  feedbackStatuses,
} from "@/lib/feedbackApi";
import { getErrorMessage } from "@/lib/userFacingMessages";
import {
  FeedbackDetails,
  FeedbackStatusBadge,
  feedbackKindNames,
  formatFeedbackDate,
} from "./FeedbackDetails";
import { useFeedbackDetail, useFeedbackPage } from "./useFeedback";

const filters = [
  ["all", "Все"],
  ["NEW", "Новые"],
  ["IN_PROGRESS", "В работе"],
  ["CLOSED", "Закрытые"],
] as const;

export function AdminFeedback({
  initialId,
  initialStatus,
}: {
  initialId?: number;
  initialStatus?: FeedbackStatus;
}) {
  const [selectedId, setSelectedId] = useState(initialId);
  const [statusFilter, setStatusFilter] = useState<"all" | FeedbackStatus>(
    initialStatus ?? "all",
  );
  const [kindFilter, setKindFilter] = useState<"all" | FeedbackKind>("all");
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search.trim(), 300);
  const load = useCallback(
    (cursor: number | null) =>
      feedbackApi.adminList(
        {
          kind: kindFilter === "all" ? undefined : kindFilter,
          status: statusFilter === "all" ? undefined : statusFilter,
          search: query || undefined,
        },
        cursor,
      ),
    [kindFilter, statusFilter, query],
  );
  const queue = useFeedbackPage(selectedId === undefined ? load : null);
  const detail = useFeedbackDetail("admin", selectedId);
  const selected = detail.item;
  const counts = queue.page?.counts;
  const totals = counts
    ? {
        all: counts.new + counts.inProgress + counts.closed,
        NEW: counts.new,
        IN_PROGRESS: counts.inProgress,
        CLOSED: counts.closed,
      }
    : null;

  return (
    <section
      aria-labelledby="feedback-admin-title"
      className="container mx-auto w-full max-w-5xl min-w-0 px-4 py-8 md:px-8 md:py-12"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1
            id="feedback-admin-title"
            className="text-3xl font-bold tracking-tight"
          >
            Обращения
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Проблемы и предложения пользователей
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/feedback">К форме обратной связи</Link>
        </Button>
      </div>

      {selectedId !== undefined ? (
        <>
          {initialId === undefined ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mb-3 -ml-2"
              onClick={() => setSelectedId(undefined)}
            >
              <ArrowLeft aria-hidden="true" /> Все обращения
            </Button>
          ) : (
            <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
              <Link href="/dashboard/feedback">
                <ArrowLeft aria-hidden="true" /> Все обращения
              </Link>
            </Button>
          )}
          {detail.error ? (
            <ErrorMessage message={detail.error} onRetry={detail.reload} />
          ) : selected ? (
            <FeedbackDetails item={selected} showAuthor>
              <AdminReply
                key={selected.id}
                item={selected}
                onSaved={detail.setItem}
                onReload={detail.reload}
              />
            </FeedbackDetails>
          ) : (
            <output className="text-sm text-muted-foreground">
              Загружаем обращение…
            </output>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 space-y-3">
            <fieldset className="flex flex-wrap gap-1">
              <legend className="sr-only">Статус обращения</legend>
              {filters.map(([key, title]) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={key === statusFilter ? "default" : "outline"}
                  aria-pressed={key === statusFilter}
                  onClick={() => setStatusFilter(key)}
                >
                  {title}
                  {totals && (
                    <span className="tabular-nums opacity-80">
                      {totals[key]}
                    </span>
                  )}
                </Button>
              ))}
            </fieldset>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative w-full sm:max-w-sm">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
                />
                <Input
                  type="search"
                  aria-label="Поиск обращений"
                  maxLength={120}
                  placeholder="Тема, автор или номер"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <Select
                value={kindFilter}
                onValueChange={(value: "all" | FeedbackKind) =>
                  setKindFilter(value)
                }
              >
                <SelectTrigger
                  aria-label="Тип обращения"
                  className="w-full sm:w-43"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Все типы</SelectItem>
                  <SelectItem value="PROBLEM">Проблемы</SelectItem>
                  <SelectItem value="SUGGESTION">Предложения</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {queue.error && (
            <ErrorMessage
              className="mb-4"
              message={queue.error}
              onRetry={queue.reload}
            />
          )}
          {!queue.page && !queue.error && (
            <output className="text-sm text-muted-foreground">
              Загружаем обращения…
            </output>
          )}
          {queue.page && (
            <ul
              aria-label="Список обращений"
              className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
            >
              {queue.page.items.length === 0 && (
                <li className="p-5 text-sm text-muted-foreground">
                  Обращения не найдены.
                </li>
              )}
              {queue.page.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    onClick={() => setSelectedId(item.id)}
                  >
                    <span
                      aria-hidden="true"
                      className={
                        item.status === "NEW"
                          ? "size-1.5 shrink-0 rounded-full bg-primary"
                          : "size-1.5 shrink-0"
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <p className="wrap-anywhere text-sm font-medium">
                        {item.subject}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.author.name} · {feedbackKindNames[item.kind]}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span>№{item.id}</span>
                        <time dateTime={item.createdAt}>
                          {formatFeedbackDate(item.createdAt)}
                        </time>
                        {item.attachments.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip aria-hidden="true" className="size-3" />
                            <span className="sr-only">Фото:</span>
                            {item.attachments.length}
                          </span>
                        )}
                      </p>
                    </div>
                    <FeedbackStatusBadge status={item.status} />
                    <ChevronRight
                      aria-hidden="true"
                      className="hidden size-4 shrink-0 text-muted-foreground sm:block"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {queue.page?.nextCursor != null && (
            <Button
              className="mt-4"
              type="button"
              variant="outline"
              disabled={queue.loadingMore}
              onClick={() => void queue.loadMore()}
            >
              {queue.loadingMore ? "Загружаем…" : "Показать ещё"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function AdminReply({
  item,
  onSaved,
  onReload,
}: {
  item: Feedback;
  onSaved: (item: Feedback) => void;
  onReload: () => void;
}) {
  const [status, setStatus] = useState(item.status);
  const [reply, setReply] = useState(item.reply ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const changed = status !== item.status || reply.trim() !== (item.reply ?? "");

  async function save() {
    if (!changed || saving) return;
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      onSaved(
        await feedbackApi.update(item.id, item.revision, status, reply.trim()),
      );
      setSaved(true);
    } catch (failure) {
      setError(getErrorMessage(failure, "Не удалось сохранить ответ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-4 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="feedback-status">Статус</Label>
        <Select
          disabled={saving}
          value={status}
          onValueChange={(value: FeedbackStatus) => setStatus(value)}
        >
          <SelectTrigger id="feedback-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(feedbackStatuses) as FeedbackStatus[]).map(
              (value) => (
                <SelectItem key={value} value={value}>
                  {feedbackStatuses[value]}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="feedback-reply">Ответ пользователю</Label>
        <Textarea
          id="feedback-reply"
          value={reply}
          disabled={saving}
          maxLength={3000}
          onChange={(event) => setReply(event.target.value)}
        />
      </div>
      {error && (
        <div className="space-y-2">
          <ErrorMessage message={error} />
          <Button type="button" variant="outline" onClick={onReload}>
            Обновить обращение
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!changed || saving}>
          {saving ? "Сохраняем…" : "Сохранить"}
        </Button>
        {saved && !changed && (
          <output className="text-sm text-muted-foreground">
            Изменения сохранены.
          </output>
        )}
      </div>
    </form>
  );
}
