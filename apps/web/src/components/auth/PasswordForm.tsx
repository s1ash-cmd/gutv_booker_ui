"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authApi } from "@/lib/authApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

export function PasswordForm({
  login,
  resetToken,
  onSaved,
}: {
  login: string;
  resetToken?: string;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("newPassword"));
    if (password.length < 8 || password.includes(" ")) {
      setError("Введите не менее 8 символов без пробелов");
      return;
    }
    if (password !== data.get("repeatPassword")) {
      setError("Новые пароли не совпадают");
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (resetToken) await authApi.resetPassword(resetToken, password);
      else
        await authApi.changePassword(
          String(data.get("currentPassword")),
          password,
        );
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, "Не удалось изменить пароль"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <input
        type="hidden"
        name="username"
        value={login}
        autoComplete="username"
      />
      {[
        ...(!resetToken ? [["currentPassword", "Текущий пароль"]] : []),
        ["newPassword", "Новый пароль"],
        ["repeatPassword", "Повторите новый пароль"],
      ].map(([name, label]) => (
        <div key={name} className="space-y-2">
          <Label htmlFor={name}>{label}</Label>
          <Input
            id={name}
            name={name}
            type={visible ? "text" : "password"}
            autoComplete={
              name === "currentPassword" ? "current-password" : "new-password"
            }
            required
            disabled={saving}
            aria-describedby={
              name === "newPassword" ? "password-hint" : undefined
            }
          />
          {name === "newPassword" && (
            <p id="password-hint" className="text-xs text-muted-foreground">
              Не менее 8 символов без пробелов
            </p>
          )}
        </div>
      ))}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Показать пароли
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Сохраняем…" : "Сохранить пароль"}
      </Button>
    </form>
  );
}
