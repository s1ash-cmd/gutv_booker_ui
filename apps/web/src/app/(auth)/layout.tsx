import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh w-full flex-1 items-center justify-center py-4">
      {children}
    </main>
  );
}
