import type { ReactNode } from "react";
import { LayoutWrapper } from "@/components/layout/LayoutWrapper";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <LayoutWrapper>
      <main className="flex w-full min-w-0 flex-1 flex-col">{children}</main>
    </LayoutWrapper>
  );
}
