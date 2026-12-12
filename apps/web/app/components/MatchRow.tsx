import Link from "next/link";
import { chaseLine, isLive, matchTitle, scoreLine, statusLabel, when } from "../lib/format";
import type { PublicMatch } from "../lib/types";

/** One fixture row: teams, live scoreline or status, venue+time. */
export function MatchRow({ m, sources }: { m: PublicMatch; sources?: Record<string, string> }) {
  const live = isLive(m);
  const score = scoreLine(m);
  return (
    <Link
      href={`/m/${m.id}`}
      className={`block rounded-xl border p-4 transition hover:bg-slate-800/60 ${
        live ? "border-amber-500/60 bg-slate-900" : "border-slate-800 bg-slate-900/50"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-100">{matchTitle(m, sources)}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {[m.stageLabel, m.venue?.name, when(m.startsAt)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {live ? (
            <>
              <p className="font-mono text-sm font-semibold text-amber-400">{score ?? statusLabel(m)}</p>
              {chaseLine(m) && <p className="mt-0.5 text-[11px] text-slate-400">{chaseLine(m)}</p>}
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-amber-500">
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                Live
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-300">{statusLabel(m)}</p>
          )}
        </div>
      </div>
    </Link>
  );
}
