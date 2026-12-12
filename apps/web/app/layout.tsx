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

const NAV: { href: string; key: string }[] = [
  { href: "/", key: "nav.tournaments" },
  { href: "/features", key: "nav.features" },
  { href: "/how-it-works", key: "nav.howItWorks" },
  { href: "/docs", key: "nav.docs" },
  { href: "/about", key: "nav.about" },
  { href: "/profile", key: "nav.profile" },
];

const FOOTER_COLS: { head: string; links: { href: string; key: string }[] }[] = [
  {
    head: "footer.product",
    links: [
      { href: "/features", key: "footer.features" },
      { href: "/how-it-works", key: "footer.howItWorks" },
      { href: "/", key: "footer.tournaments" },
    ],
  },
  {
    head: "footer.docs",
    links: [
      { href: "/docs/scoring", key: "footer.scoring" },
      { href: "/docs/organizers", key: "footer.organizers" },
      { href: "/docs/rules", key: "footer.rules" },
      { href: "/faq", key: "footer.faq" },
    ],
  },
  {
    head: "footer.about",
    links: [
      { href: "/about", key: "footer.aboutLink" },
      { href: "/score", key: "nav.score" },
      { href: "/login", key: "footer.signIn" },
    ],
  },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
          <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-lg font-bold tracking-tight text-slate-100">
              Apna<span className="text-amber-400">11</span>
            </Link>
            <div className="flex items-center gap-3 sm:gap-5">
              {NAV.map((n) => (
                <Link
                  key={n.href + n.key}
                  href={n.href}
                  className="hidden text-sm text-slate-400 hover:text-slate-200 sm:block"
                >
                  {t(n.key)}
                </Link>
              ))}
              <Link
                href="/login"
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                {t("nav.signIn")}
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-slate-800/80 bg-slate-950">
          <div className="mx-auto max-w-5xl px-4 py-10">
            <div className="grid gap-8 sm:grid-cols-4">
              <div>
                <p className="text-lg font-bold tracking-tight text-slate-100">
                  Apna<span className="text-amber-400">11</span>
                </p>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-500">
                  {t("footer.tagline")}
                </p>
              </div>
              {FOOTER_COLS.map((col) => (
                <div key={col.head}>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {t(col.head)}
                  </p>
                  <ul className="mt-3 space-y-2">
                    {col.links.map((l) => (
                      <li key={l.href + l.key}>
                        <Link href={l.href} className="text-sm text-slate-400 hover:text-amber-400">
                          {t(l.key)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-10 border-t border-slate-800/60 pt-6 text-xs text-slate-600">
              {t("footer.rights")}
            </p>
          </div>
        </footer>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
