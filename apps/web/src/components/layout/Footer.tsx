import Link from "next/link";

export function Footer() {
  return (
    <footer className="w-full border-t border-border bg-background py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] mt-auto">
      <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 text-center text-sm text-muted-foreground sm:flex-row sm:text-left md:px-8">
        <p>
          &copy; {new Date().getFullYear()} GUtv Booker. Dev by{" "}
          <a
            href="https://t.me/s1ash2k"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground hover:underline"
          >
            s1ash2k
          </a>
        </p>
        <nav
          aria-label="Полезные ссылки"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs sm:text-sm"
        >
          <Link href="/rules" className="hover:text-foreground hover:underline">
            Правила
          </Link>
          <Link
            href="/contacts"
            className="hover:text-foreground hover:underline"
          >
            Контакты
          </Link>
          <Link
            href="/feedback"
            className="hover:text-foreground hover:underline"
          >
            Обратная связь
          </Link>
        </nav>
      </div>
    </footer>
  );
}
