"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export type ReplaceRequest = { action: "edit" | "repeat"; message: string };

interface BookingActionDialogsProps {
  bookingId: number;
  actionLoading: boolean;
  isCartUpdating: boolean;
  replaceRequest: ReplaceRequest | null;
  setReplaceRequest: (value: ReplaceRequest | null) => void;
  onConfirmReplace: (action: ReplaceRequest["action"]) => void;
  showApproveDialog: boolean;
  setShowApproveDialog: (open: boolean) => void;
  onApprove: () => void;
  showRejectDialog: boolean;
  setShowRejectDialog: (open: boolean) => void;
  onReject: () => void;
  showCancelDialog: boolean;
  setShowCancelDialog: (open: boolean) => void;
  onCancel: () => void;
  showDeleteDialog: boolean;
  setShowDeleteDialog: (open: boolean) => void;
  onDelete: () => void;
  showCompleteDialog: boolean;
  setShowCompleteDialog: (open: boolean) => void;
  onComplete: () => void;
  adminComment: string;
  setAdminComment: (value: string) => void;
}

export function BookingActionDialogs({
  bookingId,
  actionLoading,
  isCartUpdating,
  replaceRequest,
  setReplaceRequest,
  onConfirmReplace,
  showApproveDialog,
  setShowApproveDialog,
  onApprove,
  showRejectDialog,
  setShowRejectDialog,
  onReject,
  showCancelDialog,
  setShowCancelDialog,
  onCancel,
  showDeleteDialog,
  setShowDeleteDialog,
  onDelete,
  showCompleteDialog,
  setShowCompleteDialog,
  onComplete,
  adminComment,
  setAdminComment,
}: BookingActionDialogsProps) {
  return (
    <>
      <Dialog
        open={replaceRequest !== null}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setReplaceRequest(null);
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {replaceRequest?.action === "edit"
                ? "Заменить корзину?"
                : "Прервать изменение бронирования?"}
            </DialogTitle>
            <DialogDescription>{replaceRequest?.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => setReplaceRequest(null)}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Оставить корзину
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (replaceRequest) onConfirmReplace(replaceRequest.action);
              }}
              disabled={actionLoading || isCartUpdating}
              className="w-full sm:w-auto"
            >
              {actionLoading
                ? "Обработка..."
                : replaceRequest?.action === "edit"
                  ? "Заменить и изменить"
                  : "Повторить бронирование"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showApproveDialog}
        onOpenChange={(open) => {
          if (!actionLoading) {
            setShowApproveDialog(open);
            if (!open) setAdminComment("");
          }
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Одобрить бронирование</DialogTitle>
            <DialogDescription>
              Добавьте комментарий для пользователя (необязательно)
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Комментарий администратора..."
            value={adminComment}
            onChange={(e) => setAdminComment(e.target.value)}
            rows={4}
            className="resize-none"
          />
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowApproveDialog(false);
                setAdminComment("");
              }}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Отмена
            </Button>
            <Button
              onClick={onApprove}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              {actionLoading ? "Обработка..." : "Одобрить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showRejectDialog}
        onOpenChange={(open) => {
          if (!actionLoading) {
            setShowRejectDialog(open);
            if (!open) setAdminComment("");
          }
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Отклонить бронирование</DialogTitle>
            <DialogDescription>Укажите причину отклонения</DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Причина отклонения..."
            value={adminComment}
            onChange={(e) => setAdminComment(e.target.value)}
            rows={4}
            required
            className="resize-none"
          />
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowRejectDialog(false);
                setAdminComment("");
              }}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={onReject}
              disabled={actionLoading || !adminComment.trim()}
              className="w-full sm:w-auto"
            >
              {actionLoading ? "Обработка..." : "Отклонить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showCancelDialog}
        onOpenChange={(open) => {
          if (!actionLoading) {
            setShowCancelDialog(open);
            if (!open) setAdminComment("");
          }
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Отменить бронирование</DialogTitle>
            <DialogDescription>
              Вы уверены, что хотите отменить это бронирование?
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Причина отмены (необязательно)..."
            value={adminComment}
            onChange={(e) => setAdminComment(e.target.value)}
            rows={4}
            className="resize-none"
          />
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowCancelDialog(false);
                setAdminComment("");
              }}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Назад
            </Button>
            <Button
              variant="destructive"
              onClick={onCancel}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              {actionLoading ? "Обработка..." : "Отменить бронирование"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          if (!actionLoading) setShowDeleteDialog(open);
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Удалить бронирование?</DialogTitle>
            <DialogDescription>
              Бронирование #{bookingId} будет удалено навсегда: оно пропадёт из
              списков, календаря и истории оборудования. Это действие нельзя
              отменить.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Назад
            </Button>
            <Button
              variant="destructive"
              onClick={onDelete}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              {actionLoading ? "Удаление..." : "Удалить навсегда"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showCompleteDialog}
        onOpenChange={(open) => {
          if (!actionLoading) setShowCompleteDialog(open);
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Завершить бронирование</DialogTitle>
            <DialogDescription>
              Вы уверены, что хотите завершить это бронирование? Убедитесь, что
              всё оборудование было возвращено.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => setShowCompleteDialog(false)}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Отмена
            </Button>
            <Button
              onClick={onComplete}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              {actionLoading ? "Обработка..." : "Завершить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
