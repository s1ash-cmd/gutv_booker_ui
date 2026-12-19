"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Критическая ошибка приложения:", error);
  }, [error]);

  return (
    <html lang="ru">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-16 text-center text-foreground antialiased">
        <h1 className="text-2xl font-bold sm:text-3xl">
          Не удалось отобразить страницу
        </h1>
        <p className="mt-3 max-w-md text-sm text-muted-foreground">
          Произошла непредвиденная ошибка. Попробуйте повторить загрузку.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Повторить
        </button>
      </body>
    </html>
  );
}
