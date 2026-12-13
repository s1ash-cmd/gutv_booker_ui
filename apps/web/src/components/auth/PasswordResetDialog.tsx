"use client";

import { type FormEvent, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { PasswordForm } from "@/components/auth/PasswordForm";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  authApi,
  type PasswordResetStatus,
  type PasswordResetTicket,
} from "@/lib/authApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

export function PasswordResetDialog({
  initialLogin,
  onClose,
  onReset,
}: {
  initialLogin: string;
  onClose: () => void;
  onReset: (login: string) => void;
}) {
  const [login, setLogin] = useState(initialLogin);
  const [ticket, setTicket] = useState<PasswordResetTicket | null>(null);
  const [status, setStatus] = useState<PasswordResetStatus>("PENDING");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      setTicket(await authApi.requestPasswordReset(login.trim()));
      setStatus("PENDING");
    } catch (err) {
      setError(getErrorMessage(err, "Не удалось отправить заявку"));
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (!ticket || status === "EXPIRED" || status === "REJECTED") return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const expiry = setTimeout(
      () => {
        setStatus("EXPIRED");
        setError("");
      },
      Math.max(0, Date.parse(ticket.expiresAt) - Date.now()),
    );

    async function check(token: string) {
      try {
        const next = await authApi.passwordResetStatus(token);
        if (!active) return;
        setError("");
        setStatus(next);
        if (next !== "PENDING") return;
      } catch {
        if (!active) return;
        setError("Не удалось проверить ответ. Пробуем ещё раз…");
      }
      timer = setTimeout(() => check(token), 5000);
    }
    if (status === "PENDING") void check(ticket.token);
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(expiry);
    };
  }, [ticket, status]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onInteractOutside={(event) => {
          if (ticket || sending) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Сбросить пароль</DialogTitle>
          <DialogDescription aria-live="polite">
            {!ticket
              ? "Введите логин. Если аккаунт существует, администратор получит заявку в Telegram. Вам привязывать Telegram не нужно."
              : status === "APPROVED"
                ? "Администратор подтвердил заявку. Задайте новый пароль. Все прежние сеансы завершатся."
                : status === "REJECTED"
                  ? "Администратор отклонил заявку. Пароль не изменился."
                  : status === "EXPIRED"
                    ? "Срок действия заявки истёк. Отправьте новую, чтобы сбросить пароль."
                    : "Ждём подтверждения администратора. Свяжитесь с ним и назовите номер заявки."}
          </DialogDescription>
        </DialogHeader>

        {!ticket ? (
          <form onSubmit={request} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-login">Логин</Label>
              <Input
                id="reset-login"
                autoComplete="username"
                required
                value={login}
                onChange={(event) => setLogin(event.target.value)}
                disabled={sending}
              />
            </div>
            <Button
              className="w-full"
              type="submit"
              disabled={sending || !login.trim()}
            >
              {sending ? "Отправляем…" : "Отправить заявку"}
            </Button>
          </form>
        ) : status === "PENDING" ? (
          <div className="space-y-3">
            <div className="rounded-lg bg-muted px-4 py-3 text-center">
              <p className="break-all text-sm">{login.trim()}</p>
              <p className="text-2xl font-semibold tracking-wider">
                № {ticket.reference}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Не закрывайте окно и не обновляйте страницу. До{" "}
              {new Date(ticket.expiresAt).toLocaleTimeString("ru-RU", {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              здесь можно будет задать новый пароль.
            </p>
          </div>
        ) : status === "APPROVED" ? (
          <PasswordForm
            login={login.trim()}
            resetToken={ticket.token}
            onSaved={() => {
              toast.success("Пароль изменён. Войдите с новым паролем.");
              onReset(login.trim());
            }}
          />
        ) : (
          <Button onClick={() => setTicket(null)}>Новая заявка</Button>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
