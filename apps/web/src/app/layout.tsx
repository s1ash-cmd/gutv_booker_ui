import "@/app/styles/globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppToaster } from "@/components/layout/AppToaster";
import { ClientThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { CartProvider } from "@/contexts/CartContext";

export const metadata: Metadata = {
  title: "GUtv booker",
  description: "Бронирование оборудования студии GUtv",
  icons: {
    icon: [
      {
        url: "/favicon-dark.svg",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/favicon-light.svg",
        media: "(prefers-color-scheme: dark)",
      },
    ],
  },
};

function getApiOrigin(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_GRAPHQL_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const apiOrigin = getApiOrigin();
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        {apiOrigin && (
          <link
            rel="preconnect"
            href={apiOrigin}
            crossOrigin="use-credentials"
          />
        )}
        <link rel="dns-prefetch" href="https://api.dicebear.com" />
      </head>
      <body className="antialiased min-h-screen flex flex-col bg-background text-foreground">
        <ClientThemeProvider>
          <AppToaster />
          <AuthProvider>
            <CartProvider>{children}</CartProvider>
          </AuthProvider>
        </ClientThemeProvider>
      </body>
    </html>
  );
}
