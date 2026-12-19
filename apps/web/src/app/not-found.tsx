import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
        Ошибка 404
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        Страница не найдена
      </h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        Возможно, ссылка устарела или страница была перенесена.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">В каталог</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/bookings/my">Мои бронирования</Link>
        </Button>
      </div>
    </main>
  );
}
