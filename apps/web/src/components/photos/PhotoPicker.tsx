"use client";

import Uppy from "@uppy/core";
import Dashboard from "@uppy/dashboard";
import ImageEditor from "@uppy/image-editor";
import Russian from "@uppy/locales/lib/ru_RU.js";
import { ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import styles from "@/components/profile/AvatarEditor.module.css";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import "@uppy/core/css/style.min.css";
import "@uppy/dashboard/css/style.min.css";
import "@uppy/image-editor/css/style.min.css";

export function PhotoPicker({
  open,
  onOpenChange,
  title,
  description,
  maxFiles,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  maxFiles?: number;
  onSave: (photo: Blob) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent
        className={styles.dialog}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <Picker
            maxFiles={maxFiles}
            busy={busy}
            setBusy={setBusy}
            onSave={onSave}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function moveFile<T>(items: readonly T[], fromIndex: number, toIndex: number) {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function Picker({
  maxFiles,
  busy,
  setBusy,
  onSave,
  onClose,
}: {
  maxFiles?: number;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onSave: (photo: Blob) => void | Promise<void>;
  onClose: () => void;
}) {
  const target = useRef<HTMLDivElement>(null);
  const uppyRef = useRef<Uppy | null>(null);
  const [files, setFiles] = useState<ReturnType<Uppy["getFiles"]>>([]);
  const fileCount = files.length;
  const [progress, setProgress] = useState({ saved: 0, total: 0 });
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const reorderDisabled = busy || editing;
  const { resolvedTheme } = useTheme();
  const shiftFile = (id: string, delta: -1 | 1) => {
    setFiles((current) => {
      const fromIndex = current.findIndex((candidate) => candidate.id === id);
      return moveFile(current, fromIndex, fromIndex + delta);
    });
  };
  useEffect(() => {
    if (!target.current) return;
    setFiles([]);
    setEditing(false);
    setDraggedId(null);
    setDragOverId(null);
    const uppy = new Uppy({
      locale: Russian,
      restrictions: {
        maxFileSize: 5 * 1024 * 1024,
        maxNumberOfFiles: maxFiles ?? null,
        allowedFileTypes: ["image/jpeg", "image/png", "image/webp"],
      },
    })
      .use(Dashboard, {
        target: target.current,
        inline: true,
        width: "100%",
        height: 330,
        theme: resolvedTheme === "dark" ? "dark" : "light",
        hideUploadButton: true,
        disableStatusBar: true,
        proudlyDisplayPoweredByUppy: false,
        note: "JPG, PNG или WebP · до 5 МБ",
        locale: {
          strings: {
            dropPasteFiles: "Перетащите фото сюда или %{browseFiles}",
            browseFiles: "выберите файлы",
          },
        },
      })
      .use(ImageEditor, {
        quality: 0.85,
        cropperOptions: { viewMode: 1, autoCropArea: 1 },
      });
    uppyRef.current = uppy;
    const updateFiles = () => {
      const next = uppy.getFiles();
      setFiles((current) => {
        const ordered = current.flatMap((file) => {
          const updated = next.find((candidate) => candidate.id === file.id);
          return updated ? [updated] : [];
        });
        return [
          ...ordered,
          ...next.filter((file) => !current.some((old) => old.id === file.id)),
        ];
      });
    };
    uppy.on("file-added", () => {
      updateFiles();
      setError(null);
    });
    uppy.on("file-removed", () => {
      updateFiles();
      setDraggedId(null);
      setDragOverId(null);
    });
    uppy.on("thumbnail:generated", updateFiles);
    uppy.on("file-editor:start", () => {
      setEditing(true);
      setDraggedId(null);
      setDragOverId(null);
    });
    uppy.on("file-editor:complete", () => {
      updateFiles();
      setEditing(false);
    });
    uppy.on("file-editor:cancel", () => setEditing(false));
    return () => {
      uppyRef.current = null;
      uppy.destroy();
    };
  }, [resolvedTheme, maxFiles]);
  return (
    <>
      <div
        ref={target}
        className={styles.picker}
        aria-busy={busy}
        style={busy ? { pointerEvents: "none", opacity: 0.6 } : undefined}
      />
      {fileCount > 1 && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Перетащите миниатюры или используйте стрелки, чтобы задать порядок
            добавления фото в галерею.
          </p>
          <ul
            className="flex gap-2 overflow-x-auto p-1"
            aria-label="Порядок загрузки фотографий"
          >
            {files.map((file, index) => {
              const isDragging = draggedId === file.id;
              const isDropTarget =
                dragOverId === file.id &&
                draggedId !== null &&
                draggedId !== file.id;
              return (
                <li
                  key={file.id}
                  draggable={!reorderDisabled}
                  onDragStart={(event) => {
                    if (reorderDisabled) {
                      event.preventDefault();
                      return;
                    }
                    setDraggedId(file.id);
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", file.id);
                  }}
                  onDragOver={(event) => {
                    if (reorderDisabled || !draggedId || draggedId === file.id)
                      return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    if (dragOverId !== file.id) setDragOverId(file.id);
                  }}
                  onDragLeave={(event) => {
                    if (
                      dragOverId === file.id &&
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                      )
                    ) {
                      setDragOverId(null);
                    }
                  }}
                  onDrop={(event) => {
                    if (reorderDisabled || !draggedId) return;
                    event.preventDefault();
                    const sourceId = draggedId;
                    setDraggedId(null);
                    setDragOverId(null);
                    if (sourceId === file.id) return;
                    setFiles((current) => {
                      const fromIndex = current.findIndex(
                        (candidate) => candidate.id === sourceId,
                      );
                      const toIndex = current.findIndex(
                        (candidate) => candidate.id === file.id,
                      );
                      return moveFile(current, fromIndex, toIndex);
                    });
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`relative w-24 shrink-0 rounded-lg border bg-card p-1 transition-[opacity,border-color,box-shadow] duration-150 ${
                    reorderDisabled ? "" : "cursor-grab active:cursor-grabbing"
                  } ${isDragging ? "opacity-50" : ""} ${
                    isDropTarget ? "border-primary ring-2 ring-primary/40" : ""
                  }`}
                >
                  {file.preview ? (
                    // biome-ignore lint/performance/noImgElement: Uppy generates local image previews.
                    <img
                      src={file.preview}
                      alt=""
                      draggable={false}
                      className="h-16 w-full rounded object-cover"
                    />
                  ) : (
                    <div className="h-16 rounded bg-muted" />
                  )}
                  <span className="mt-1 flex items-center gap-1 text-xs">
                    <GripVertical className="size-3 shrink-0 text-muted-foreground" />
                    <span className="truncate">
                      {index + 1}. {file.name}
                    </span>
                  </span>
                  <div className="mt-1 flex items-center gap-1">
                    <button
                      type="button"
                      disabled={reorderDisabled || index === 0}
                      aria-label={`Переместить фото ${index + 1} (${file.name}) левее`}
                      onClick={() => shiftFile(file.id, -1)}
                      className="inline-flex h-7 flex-1 items-center justify-center rounded border border-border/70 bg-muted/40 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronLeft className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={reorderDisabled || index === files.length - 1}
                      aria-label={`Переместить фото ${index + 1} (${file.name}) правее`}
                      onClick={() => shiftFile(file.id, 1)}
                      className="inline-flex h-7 flex-1 items-center justify-center rounded border border-border/70 bg-muted/40 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Пропорции фото сохраняются. Для изменения кадра нажмите на значок
        карандаша.
      </p>
      {error && <ErrorMessage message={error} />}
      <div className={styles.footer}>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          Отмена
        </Button>
        <Button
          type="button"
          disabled={!fileCount || editing || busy}
          onClick={async () => {
            const uppy = uppyRef.current;
            const orderedFiles = files.map((file) => uppy?.getFile(file.id));
            if (!uppy || !orderedFiles.length) return;
            setProgress({ saved: 0, total: files.length });
            setDraggedId(null);
            setDragOverId(null);
            setBusy(true);
            setError(null);
            try {
              for (const [index, file] of orderedFiles.entries()) {
                if (!file || !(file.data instanceof Blob)) {
                  throw new Error("Не удалось прочитать фото");
                }
                await onSave(file.data);
                uppy.removeFile(file.id);
                setProgress({ saved: index + 1, total: files.length });
              }
              onClose();
            } catch (err) {
              setError(
                err instanceof Error
                  ? `${err.message}. Оставшиеся фото можно загрузить повторно.`
                  : "Не удалось сохранить фото. Оставшиеся фото можно загрузить повторно.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? `Сохранение ${progress.saved} / ${progress.total}…`
            : fileCount > 1
              ? `Добавить фото (${fileCount})`
              : "Добавить фото"}
        </Button>
      </div>
    </>
  );
}
