"use client";

import { Menu } from "lucide-react";
import { type ComponentType, useCallback, useEffect, useState } from "react";
import type { MobileMenuDrawerProps } from "@/components/layout/MobileMenuDrawer";
import { Button } from "@/components/ui/button";
import { scheduleIdleTask } from "@/lib/prefetch";

type DrawerComponent = ComponentType<MobileMenuDrawerProps>;

let cachedDrawer: DrawerComponent | null = null;
let drawerPromise: Promise<DrawerComponent> | null = null;

function loadDrawer(): Promise<DrawerComponent> {
  if (cachedDrawer) return Promise.resolve(cachedDrawer);
  if (!drawerPromise) {
    drawerPromise = import("@/components/layout/MobileMenuDrawer")
      .then((mod) => {
        cachedDrawer = mod.MobileMenuDrawer;
        return mod.MobileMenuDrawer;
      })
      .catch((error) => {
        drawerPromise = null;
        throw error;
      });
  }
  return drawerPromise;
}

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [Drawer, setDrawer] = useState<DrawerComponent | null>(
    () => cachedDrawer,
  );

  const ensureDrawerLoaded = useCallback(() => {
    if (cachedDrawer) {
      setDrawer((current: DrawerComponent | null) => current ?? cachedDrawer);
      return;
    }
    void loadDrawer()
      .then((component) => {
        setDrawer((current: DrawerComponent | null) => current ?? component);
      })
      .catch(() => undefined);
  }, []);

  // Preload and register the drawer during idle time (Radix Sheet renders zero
  // portal DOM while closed) so the very first tap opens synchronously on frame 1.
  useEffect(() => scheduleIdleTask(ensureDrawerLoaded), [ensureDrawerLoaded]);

  const handleOpen = useCallback(() => {
    if (cachedDrawer) {
      setDrawer((current: DrawerComponent | null) => current ?? cachedDrawer);
      setOpen(true);
      return;
    }
    void loadDrawer()
      .then((component) => {
        setDrawer((current: DrawerComponent | null) => current ?? component);
        setOpen(true);
      })
      .catch(() => undefined);
  }, []);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden shrink-0 hover:bg-secondary/50"
        aria-label="Открыть меню"
        aria-expanded={open}
        onPointerEnter={ensureDrawerLoaded}
        onPointerDown={ensureDrawerLoaded}
        onTouchStart={ensureDrawerLoaded}
        onFocus={ensureDrawerLoaded}
        onClick={handleOpen}
      >
        <Menu className="h-5 w-5" />
      </Button>
      {Drawer && <Drawer open={open} onOpenChange={setOpen} />}
    </>
  );
}
