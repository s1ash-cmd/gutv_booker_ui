"use client";

import {
  ArrowLeft,
  Bug,
  ChevronRight,
  History,
  Lightbulb,
  Paperclip,
  Plus,
  Send,
  X,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useRef, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import {
  staggerStyle,
  useSlidingIndicator,
} from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { type FeedbackKind, feedbackApi } from "@/lib/feedbackApi";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { cn, randomId } from "@/lib/utils";
import {
  FeedbackDetails,
  FeedbackStatusBadge,
  feedbackKindNames,
} from "./FeedbackDetails";
import { useFeedbackDetail, useFeedbackPage } from "./useFeedback";

const kinds = {
  PROBLEM: {
    label: "Что-то не работает",
    icon: Bug,
    subject: "Что не работает?",
    example: "Например, не выбирается дата брони",
    hint: "Что вы делали, что произошло и какого результата вы ожидали?",
  },
  SUGGESTION: {
    label: "Есть предложение",
    icon: Lightbulb,
    subject: "Что предлагаете?",
    example: "Например, добавить избранное оборудование",
    hint: "Что хочется добавить или изменить и в какой ситуации это поможет?",
  },
} as const;

const imageTypes = ["image/png", "image/jpeg", "image/webp"];
const maxPhotos = 10;
const maxImageSize = 5 * 1024 * 1024;

export function FeedbackForm() {
  const { user, isLoading } = useAuth();

  return (
    <main className="container mx-auto w-full max-w-4xl min-w-0 px-4 py-8 md:px-8 md:py-12">
      {user ? (
        <SignedInFeedback />
      ) : (
        <>
          <h1 className="design-headline-reveal mb-6 text-3xl font-bold tracking-tight">
            Обратная связь
          </h1>
          {isLoading ? (
            <output className="text-sm text-muted-foreground">
              Загружаем профиль…
            </output>
          ) : (
            <Card className="design-stagger-item">
              <CardContent className="space-y-4 text-center">
                <p className="text-sm text-muted-foreground">
                  Войдите, чтобы отправить обращение и получить ответ.
                </p>
                <Button asChild>
                  <Link href="/login?next=/feedback">Войти</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </main>
  );
}

function SignedInFeedback() {
  const [view, setView] = useState<"form" | "list">("form");
  const [selectedId, setSelectedId] = useState<number>();
  const [sentId, setSentId] = useState<number>();
  const [kind, setKind] = useState<FeedbackKind>("PROBLEM");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const kindTrackRef = useRef<HTMLDivElement>(null);
  const { style: kindIndicatorStyle, visible: kindIndicatorVisible } =
    useSlidingIndicator(kindTrackRef, `${view}:${kind}`);
  const [uploaded, setUploaded] = useState(0);
  const submission = useRef<{
    id: string;
    kind: FeedbackKind;
    subject: string;
    message: string;
    files: File[];
  } | null>(null);
  const history = useFeedbackPage(
    view === "list" && selectedId === undefined ? feedbackApi.myList : null,
  );
  const detail = useFeedbackDetail("my", selectedId);
  const selected = detail.item;
  const fields = kinds[kind];

  function showList() {
    setSelectedId(undefined);
    setView("list");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (saving || !cleanSubject || cleanMessage.length < 10) return;

    setSaving(true);
    setUploaded(0);
    setSubmitError("");
    try {
      if (
        !submission.current ||
        submission.current.kind !== kind ||
        submission.current.subject !== cleanSubject ||
        submission.current.message !== cleanMessage ||
        submission.current.files !== files
      ) {
        submission.current = {
          id: randomId(),
          kind,
          subject: cleanSubject,
          message: cleanMessage,
          files,
        };
      }
      const item = await feedbackApi.create(
        submission.current.id,
        kind,
        cleanSubject,
        cleanMessage,
        files,
        setUploaded,
      );
      submission.current = null;
      detail.setItem(item);
      setSentId(item.id);
      setSelectedId(item.id);
      setView("list");
      setKind("PROBLEM");
      setSubject("");
      setMessage("");
      setFiles([]);
      setFileError("");
    } catch (failure) {
      setSubmitError(
        getErrorMessage(
          failure,
          "Не удалось отправить обращение. Попробуйте ещё раз",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  function addFiles(added: File[]) {
    if (files.length + added.length > maxPhotos) {
      setFileError(`Можно прикрепить не больше ${maxPhotos} фото.`);
    } else if (added.some((file) => !imageTypes.includes(file.type))) {
      setFileError("Выберите изображение в формате PNG, JPG или WebP.");
    } else if (added.some((file) => file.size > maxImageSize)) {
      setFileError("Размер одного фото не должен превышать 5 МБ.");
    } else {
      setFiles([...files, ...added]);
      setFileError("");
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <h1 className="design-headline-reveal text-3xl font-bold tracking-tight">
          Обратная связь
        </h1>
        {view === "form" ? (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={showList}
          >
            <History aria-hidden="true" /> Мои обращения
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => {
              setSelectedId(undefined);
              setSentId(undefined);
              setView("form");
            }}
          >
            <Plus aria-hidden="true" /> Новое обращение
          </Button>
        )}
      </div>

      {view === "form" ? (
        <Card className="design-stagger-item">
          <CardContent className="px-4 sm:px-6">
            <form
              onSubmit={(event) => void submit(event)}
              className="space-y-5"
            >
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Тип обращения</legend>
                <div className="max-w-full overflow-x-auto">
                  <div
                    ref={kindTrackRef}
                    className="relative inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1"
                  >
                    <span
                      aria-hidden="true"
                      style={kindIndicatorStyle}
                      className="pointer-events-none absolute top-0 left-0 rounded-md bg-primary shadow-xs transition-[transform,width,height,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    />
                    {(Object.keys(kinds) as FeedbackKind[]).map((value) => {
                      const Icon = kinds[value].icon;
                      const active = kind === value;
                      return (
                        <label
                          key={value}
                          data-active={active}
                          className={cn(
                            "relative z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors duration-200 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary",
                            saving && "pointer-events-none opacity-50",
                            active
                              ? cn(
                                  "text-primary-foreground",
                                  !kindIndicatorVisible && "bg-primary",
                                )
                              : "text-foreground hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
                          )}
                        >
                          <input
                            type="radio"
                            name="feedback-kind"
                            value={value}
                            checked={active}
                            disabled={saving}
                            onChange={() => setKind(value)}
                            className="sr-only"
                          />
                          <Icon
                            aria-hidden="true"
                            className={cn(
                              "size-4 shrink-0 transition-colors duration-200 max-sm:hidden",
                              active && "text-primary-foreground",
                            )}
                          />
                          {kinds[value].label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </fieldset>

              <div className="space-y-2">
                <Label htmlFor="feedback-subject">{fields.subject}</Label>
                <Input
                  id="feedback-subject"
                  disabled={saving}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder={fields.example}
                  required
                  maxLength={120}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="feedback-message">Описание</Label>
                <Textarea
                  id="feedback-message"
                  disabled={saving}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  aria-describedby="feedback-hint"
                  rows={5}
                  className="min-h-28 resize-y"
                  required
                  minLength={10}
                  maxLength={3000}
                />
                <p id="feedback-hint" className="text-sm text-muted-foreground">
                  {fields.hint}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Фото
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    (необязательно)
                  </span>
                </p>
                <Input
                  ref={fileInput}
                  id="feedback-files"
                  type="file"
                  hidden
                  accept={imageTypes.join(",")}
                  multiple
                  onChange={(event) => {
                    addFiles(Array.from(event.currentTarget.files ?? []));
                    event.currentTarget.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={files.length === maxPhotos || saving}
                  aria-describedby="feedback-file-hint"
                  onClick={() => fileInput.current?.click()}
                >
                  <Paperclip aria-hidden="true" /> Прикрепить фото
                </Button>
                <p
                  id="feedback-file-hint"
                  className="text-xs text-muted-foreground"
                >
                  До {maxPhotos} фото в PNG, JPG или WebP. До 5 МБ каждое.
                </p>
                {files.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Выбрано {files.length} из {maxPhotos}
                  </p>
                )}
                {files.length > 0 && (
                  <ul className="space-y-1">
                    {files.map((file, index) => (
                      <li
                        key={`${file.name}-${file.lastModified}-${index}`}
                        style={staggerStyle(index)}
                        className="design-stagger-item flex items-center gap-2 rounded-md bg-muted/40 px-2 text-sm"
                      >
                        <Paperclip
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        <span className="min-w-0 flex-1 wrap-anywhere">
                          {file.name}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={saving}
                          aria-label={`Удалить ${file.name}`}
                          onClick={() => {
                            setFiles(
                              files.filter((_, position) => position !== index),
                            );
                            setFileError("");
                          }}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {fileError && <ErrorMessage message={fileError} />}
              </div>

              {submitError && <ErrorMessage message={submitError} />}
              <div className="flex justify-end border-t border-border pt-4">
                <Button
                  type="submit"
                  className="w-full sm:w-auto"
                  disabled={
                    saving || !subject.trim() || message.trim().length < 10
                  }
                >
                  <Send aria-hidden="true" />{" "}
                  {saving
                    ? uploaded < files.length
                      ? `Загрузка фото ${uploaded + 1} из ${files.length}…`
                      : "Отправляем…"
                    : "Отправить обращение"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : selectedId !== undefined ? (
        <div className="design-stagger-item">
          {sentId === selectedId && (
            <output className="mb-4 block rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">
              Обращение №{selectedId} отправлено.
            </output>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mb-3 -ml-2"
            onClick={showList}
          >
            <ArrowLeft aria-hidden="true" /> Мои обращения
          </Button>
          {detail.error ? (
            <ErrorMessage message={detail.error} onRetry={detail.reload} />
          ) : selected ? (
            <FeedbackDetails item={selected}>
              <div className="rounded-lg bg-muted/40 p-4 text-sm">
                <h3 className="mb-1 font-medium">Ответ администратора</h3>
                <p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                  {selected.reply || "Пока без ответа."}
                </p>
              </div>
            </FeedbackDetails>
          ) : (
            <output className="text-sm text-muted-foreground">
              Загружаем обращение…
            </output>
          )}
        </div>
      ) : (
        <section aria-label="Мои обращения">
          <h2 className="design-headline-reveal mb-3 text-lg font-semibold">
            Мои обращения
          </h2>
          {history.error && (
            <ErrorMessage
              className="mb-3"
              message={history.error}
              onRetry={history.reload}
            />
          )}
          {!history.page && !history.error && (
            <output className="text-sm text-muted-foreground">
              Загружаем обращения…
            </output>
          )}
          {history.page && (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {history.page.items.length === 0 && (
                <li className="p-5 text-sm text-muted-foreground">
                  У вас пока нет обращений.
                </li>
              )}
              {history.page.items.map((item, index) => {
                const Icon = kinds[item.kind].icon;
                return (
                  <li
                    key={item.id}
                    style={staggerStyle(index)}
                    className="design-stagger-item"
                  >
                    <button
                      type="button"
                      className="group flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-200 hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                      onClick={() => setSelectedId(item.id)}
                    >
                      <Icon
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="wrap-anywhere text-sm font-medium">
                          {item.subject}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          №{item.id} · {feedbackKindNames[item.kind]}
                        </p>
                      </div>
                      <FeedbackStatusBadge status={item.status} />
                      <ChevronRight
                        aria-hidden="true"
                        className="hidden size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-foreground sm:block"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {history.page?.nextCursor != null && (
            <Button
              className="mt-4"
              type="button"
              variant="outline"
              disabled={history.loadingMore}
              onClick={() => void history.loadMore()}
            >
              {history.loadingMore ? "Загружаем…" : "Показать ещё"}
            </Button>
          )}
        </section>
      )}
    </>
  );
}
