"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Необработанная ошибка страницы:", error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-sm font-medium uppercase tracking-widest text-destructive">
        Произошла ошибка
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        Что-то пошло не так
      </h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        Попробуйте обновить страницу или вернуться в каталог оборудования.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={reset}>
          Попробовать снова
        </Button>
        <Button asChild variant="outline">
          <Link href="/">В каталог</Link>
        </Button>
      </div>
    </main>
  );
}
