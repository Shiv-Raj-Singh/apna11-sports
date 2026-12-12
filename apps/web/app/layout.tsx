import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

// NFR-004: installable PWA — manifest + theme; service worker registers
// via next-pwa when offline shell lands (Epic 0 ships manifest only).
export const metadata: Metadata = {
  title: "Apna11 Sports",
  description: "Village cricket tournaments — live scores, free public viewing",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#14532d" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-gray-900">{children}</body>
    </html>
  );
}
