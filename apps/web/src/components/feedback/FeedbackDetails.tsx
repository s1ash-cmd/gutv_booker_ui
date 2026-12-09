"use client";

import { Paperclip } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getAvatarUrl } from "@/lib/avatar";
import {
  type Feedback,
  type FeedbackPhoto,
  type FeedbackStatus,
  feedbackApi,
  feedbackStatuses,
} from "@/lib/feedbackApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

export const feedbackKindNames = {
  PROBLEM: "Проблема",
  SUGGESTION: "Предложение",
} as const;

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});

export function formatFeedbackDate(createdAt: string) {
  return dateFormat.format(new Date(createdAt));
}

export function FeedbackStatusBadge({ status }: { status: FeedbackStatus }) {
  const classes = {
    NEW: "border-transparent bg-primary/10 text-foreground",
    IN_PROGRESS: "border-transparent bg-booking-pending/15 text-foreground",
    CLOSED: "border-transparent bg-muted text-muted-foreground",
  };
  return (
    <Badge variant="outline" className={classes[status]}>
      {feedbackStatuses[status]}
    </Badge>
  );
}

export function FeedbackDetails({
  item,
  showAuthor = false,
  children,
}: {
  item: Feedback;
  showAuthor?: boolean;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            №{item.id} · {feedbackKindNames[item.kind]}
          </span>
          <time dateTime={item.createdAt}>
            {formatFeedbackDate(item.createdAt)} МСК
          </time>
          <FeedbackStatusBadge status={item.status} />
        </div>
        <h2 className="wrap-anywhere text-xl font-semibold">{item.subject}</h2>
        {showAuthor && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Avatar className="size-6" aria-hidden="true">
              <AvatarImage
                src={getAvatarUrl(
                  item.author.login,
                  item.author.role,
                  item.author.avatarSeed,
                  item.author.avatarUrl,
                )}
                alt=""
              />
              <AvatarFallback className="text-xs">
                {item.author.name.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 wrap-anywhere">{item.author.name}</span>
          </div>
        )}
        <p className="whitespace-pre-wrap wrap-anywhere text-sm">
          {item.message}
        </p>
        {item.attachments.length > 0 && (
          <section aria-label="Вложения" className="space-y-2">
            <h3 className="text-sm font-medium">
              Фото · {item.attachments.length}
            </h3>
            <ul className="flex flex-wrap gap-2">
              {item.attachments.map((file) => (
                <li key={file.id} className="min-w-0 max-w-full">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="max-w-full"
                      >
                        <Paperclip aria-hidden="true" />
                        <span className="truncate">{file.name}</span>
                      </Button>
                    </DialogTrigger>
                    <DialogContent
                      className="sm:max-w-3xl"
                      aria-describedby={undefined}
                    >
                      <DialogTitle className="wrap-anywhere pr-6">
                        {file.name}
                      </DialogTitle>
                      <AttachmentImage file={file} />
                    </DialogContent>
                  </Dialog>
                </li>
              ))}
            </ul>
          </section>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

function AttachmentImage({ file }: { file: FeedbackPhoto }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void feedbackApi.photo(file.id).then(
      (source) => {
        if (active) setUrl(source);
      },
      (failure: unknown) => {
        if (active)
          setError(getErrorMessage(failure, "Не удалось открыть изображение"));
      },
    );
    return () => {
      active = false;
    };
  }, [file.id]);

  if (error) return <ErrorMessage message={error} />;
  if (!url)
    return (
      <output className="text-sm text-muted-foreground">Загружаем фото…</output>
    );

  return (
    // biome-ignore lint/performance/noImgElement: This is authenticated image data, not a public URL.
    <img
      src={url}
      alt={file.name}
      className="mx-auto max-h-[70dvh] w-auto max-w-full object-contain"
      onError={() => setError("Не удалось открыть изображение")}
    />
  );
}
