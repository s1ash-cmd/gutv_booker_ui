import type { ReactNode } from "react";
import { LayoutWrapper } from "@/components/layout/LayoutWrapper";
import { PageTransition } from "@/components/motion/MotionPrimitives";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <LayoutWrapper>
      <main className="flex w-full min-w-0 flex-1 flex-col">
        <PageTransition>{children}</PageTransition>
      </main>
    </LayoutWrapper>
  );
}
