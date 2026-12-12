import Link from "next/link";
import type { ReactNode } from "react";

/** Shared chrome for content/marketing pages — hero, sections, cards. */

export function PageHero({
  kicker,
  title,
  lede,
}: {
  kicker: string;
  title: string;
  lede: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-950 px-6 py-12 sm:px-10">
      <div className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">{kicker}</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">{title}</h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">{lede}</p>
    </div>
  );
}

export function SectionHead({
  kicker,
  title,
  sub,
}: {
  kicker?: string;
  title: string;
  sub?: string;
}) {
  return (
    <div>
      {kicker ? (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">{kicker}</p>
      ) : null}
      <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">{title}</h2>
      {sub ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">{sub}</p> : null}
    </div>
  );
}

export function Card({
  title,
  body,
  icon,
}: {
  title: string;
  body: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-slate-700 hover:bg-slate-900">
      {icon ? <div className="mb-3 text-amber-400">{icon}</div> : null}
      <h3 className="font-semibold text-slate-100">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{body}</p>
    </div>
  );
}

export function DocCard({
  href,
  title,
  body,
  cta,
}: {
  href: string;
  title: string;
  body: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-amber-500/50 hover:bg-slate-900"
    >
      <h3 className="font-semibold text-slate-100 group-hover:text-amber-400">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{body}</p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-amber-500">{cta} →</p>
    </Link>
  );
}

export function StepList({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="relative space-y-8 border-l border-slate-800 pl-8">
      {steps.map((s, i) => (
        <li key={s.title} className="relative">
          <span className="absolute -left-[41px] flex h-6 w-6 items-center justify-center rounded-full border border-emerald-600 bg-emerald-950 text-[11px] font-bold text-emerald-300">
            {i + 1}
          </span>
          <h3 className="font-semibold text-slate-100">{s.title}</h3>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-400">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

/* Minimal inline icon set — stroke-only, currentColor. */
export function Icon({ name }: { name: "bolt" | "card" | "table" | "eye" | "signal" | "users" }) {
  const paths: Record<string, ReactNode> = {
    bolt: <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" />,
    card: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 9h4M7 13h7M7 17h5" />
      </>
    ),
    table: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M9 10v10M15 10v10" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    ),
    signal: (
      <>
        <path d="M4 18v-3M9 18v-6M14 18V9M19 18V5" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19c.8-3 3-4.5 5.5-4.5S13.7 16 14.5 19M16 5.5a3 3 0 0 1 0 5.8M17.5 14.9c1.6.6 2.7 1.9 3.2 4.1" />
      </>
    ),
  };
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
