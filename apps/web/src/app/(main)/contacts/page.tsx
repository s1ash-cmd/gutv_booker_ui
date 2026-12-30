import { Bug, ChevronRight, MessageSquare, Send, User } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

function staggerStyle(index: number): CSSProperties {
  return { "--stagger-i": index } as CSSProperties;
}

export default function ContactsPage() {
  return (
    <main className="bg-background px-4 py-6 sm:px-6 lg:px-8">
      <div className="design-stagger-item max-w-2xl mx-auto bg-card rounded-lg shadow-md p-6 border border-border">
        <h1 className="design-headline-reveal text-2xl lg:text-3xl font-bold text-card-foreground mb-4 lg:mb-6">
          Контакты для связи
        </h1>

        <section className="mb-6 lg:mb-8">
          <div className="space-y-4 lg:space-y-5">
            <div
              style={staggerStyle(0)}
              className="design-stagger-item p-4 lg:p-5 bg-secondary rounded-lg border border-border transition-[border-color] duration-200 hover:border-primary/35"
            >
              <h2 className="text-lg lg:text-xl font-semibold text-secondary-foreground mb-3 lg:mb-4">
                Директор студии
              </h2>
              <div className="space-y-2 lg:space-y-2.5">
                <div className="flex items-center gap-2 lg:gap-3">
                  <User className="w-4 h-4 lg:w-5 lg:h-5 text-muted-foreground shrink-0" />
                  <span className="text-foreground font-medium text-sm lg:text-base">
                    Адельшин Джемильхан
                  </span>
                </div>
                <div className="flex items-center gap-2 lg:gap-3">
                  <Send className="w-4 h-4 lg:w-5 lg:h-5 text-muted-foreground shrink-0" />
                  <a
                    href="https://t.me/pzr_enjoyer"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground transition-colors duration-200 text-sm lg:text-base"
                  >
                    @pzr_enjoyer
                  </a>
                </div>
              </div>
            </div>

            <div
              style={staggerStyle(1)}
              className="design-stagger-item p-4 lg:p-5 bg-secondary rounded-lg border border-border transition-[border-color] duration-200 hover:border-primary/35"
            >
              <h2 className="text-lg lg:text-xl font-semibold text-secondary-foreground mb-3 lg:mb-4">
                Технический директор
              </h2>
              <div className="space-y-2 lg:space-y-2.5">
                <div className="flex items-center gap-2 lg:gap-3">
                  <User className="w-4 h-4 lg:w-5 lg:h-5 text-muted-foreground shrink-0" />
                  <span className="text-foreground font-medium text-sm lg:text-base">
                    Борисов Максим
                  </span>
                </div>
                <div className="flex items-center gap-2 lg:gap-3">
                  <Send className="w-4 h-4 lg:w-5 lg:h-5 text-muted-foreground shrink-0" />
                  <a
                    href="https://t.me/mspieler"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground transition-colors duration-200 text-sm lg:text-base"
                  >
                    @mspieler
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section style={staggerStyle(2)} className="design-stagger-item">
          <h2 className="text-xl lg:text-2xl font-semibold text-card-foreground mb-3 lg:mb-4 flex items-center gap-2">
            <Bug className="w-5 h-5 lg:w-6 lg:h-6" />
            Нашли баг?
          </h2>
          <div className="p-4 lg:p-5 bg-secondary rounded-lg border border-border transition-[border-color] duration-200 hover:border-primary/35">
            <div className="space-y-2 lg:space-y-2.5">
              <div className="flex items-center gap-2 lg:gap-3">
                <User className="w-4 h-4 lg:w-5 lg:h-5 text-muted-foreground shrink-0" />
                <span className="text-foreground font-medium text-sm lg:text-base">
                  Петров Дмитрий
                </span>
              </div>
              <div className="flex items-center gap-2 lg:gap-3">
                <Send className="w-4 h-4 lg:w-5 lg:h-5 text-muted-foreground shrink-0" />
                <a
                  href="https://t.me/s1ash2k"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground transition-colors duration-200 text-sm lg:text-base"
                >
                  @s1ash2k
                </a>
              </div>
            </div>
          </div>
        </section>

        <div
          style={staggerStyle(3)}
          className="design-stagger-item mt-6 border-t border-border pt-3"
        >
          <Link
            href="/feedback"
            className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors duration-200 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
          >
            <MessageSquare
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">
                Написать обращение
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Сообщить о проблеме или предложить улучшение
              </span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </main>
  );
}
