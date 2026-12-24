"use client";

import dynamic from "next/dynamic";

const LazyToaster = dynamic(
  () => import("react-hot-toast").then((mod) => mod.Toaster),
  { ssr: false },
);

const toastOptions = {
  style: {
    background: "var(--popover)",
    color: "var(--popover-foreground)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius)",
    boxShadow: "0 10px 30px -10px rgb(0 0 0 / 0.25)",
  },
  success: {
    iconTheme: {
      primary: "var(--success)",
      secondary: "var(--popover)",
    },
  },
  error: {
    iconTheme: {
      primary: "var(--destructive)",
      secondary: "var(--popover)",
    },
  },
};

export function AppToaster() {
  return <LazyToaster position="top-center" toastOptions={toastOptions} />;
}
