import type { ReactNode } from "react";
import { PageTransition } from "@/components/motion/MotionPrimitives";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh w-full flex-1 items-center justify-center py-4">
      <PageTransition className="w-full items-center justify-center">
        {children}
      </PageTransition>
    </main>
  );
}
