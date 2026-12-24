"use client";

import { Menu } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const loadDrawer = () =>
  import("@/components/layout/MobileMenuDrawer").then(
    (mod) => mod.MobileMenuDrawer,
  );

const MobileMenuDrawer = dynamic(loadDrawer, { ssr: false });

let preloaded = false;
function preloadDrawer() {
  if (preloaded) return;
  preloaded = true;
  void loadDrawer().catch(() => {
    preloaded = false;
  });
}

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden shrink-0 hover:bg-secondary/50"
        aria-label="Открыть меню"
        aria-expanded={open}
        onPointerEnter={preloadDrawer}
        onFocus={preloadDrawer}
        onClick={() => {
          setEverOpened(true);
          setOpen(true);
        }}
      >
        <Menu className="h-5 w-5" />
      </Button>
      {everOpened && <MobileMenuDrawer open={open} onOpenChange={setOpen} />}
    </>
  );
}
