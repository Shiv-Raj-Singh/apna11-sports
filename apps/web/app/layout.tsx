import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ServiceWorkerRegister } from "./components/ServiceWorkerRegister";
import { t } from "./lib/strings";
import "./globals.css";

// NFR-004: installable PWA — manifest + theme; service worker registers
// via next-pwa when offline shell lands.
export const metadata: Metadata = {
  title: { default: "Apna11 Sports", template: "%s — Apna11 Sports" },
  description: "Village cricket tournaments — live scores, free public viewing",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#14532d" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100">
        <header className="border-b border-slate-800">
          <nav className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-bold tracking-tight text-slate-100">
              Apna<span className="text-amber-400">11</span>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/" className="text-sm text-slate-400 hover:text-slate-200">
                {t("nav.tournaments")}
              </Link>
              <Link href="/score" className="text-sm text-slate-400 hover:text-slate-200">
                {t("nav.score")}
              </Link>
              <Link
                href="/login"
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-amber-400"
              >
                {t("nav.signIn")}
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
