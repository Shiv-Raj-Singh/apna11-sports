import { t } from "../lib/strings";
import Link from "next/link";
import type { Leaderboard, StandingRow } from "../lib/types";

/** PUBLIC-007 / POINTS-001 — league table, materialized server-side. */
export function PointsTable({ rows }: { rows: StandingRow[] }) {
  if (rows.length === 0) return null;
  const cols = ["P", "W", "L", "T", "NR", "Pts", "NRR"];
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">{t("tournament.pointsTable")}</h2>
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/50">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">{t("table.team")}</th>
              {cols.map((c) => (
                <th key={c} className="px-2 py-2 text-right">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.teamId} className="border-b border-slate-800/60 last:border-0">
                <td className="px-3 py-2 text-slate-500">{r.rank}</td>
                <td className="px-3 py-2">
                  <Link href={`/team/${r.teamId}`} className="font-medium text-slate-100 hover:text-amber-300">
                    {r.name}
                  </Link>
                  {r.qualified && (
                    <span className="ml-1.5 rounded bg-emerald-500/15 px-1 py-0.5 text-[10px] font-semibold text-emerald-400">Q</span>
                  )}
                </td>
                {[r.played, r.won, r.lost, r.tied, r.noResult].map((v, i) => (
                  <td key={i} className="px-2 py-2 text-right text-slate-300">{v}</td>
                ))}
                <td className="px-2 py-2 text-right font-semibold text-slate-100">{r.points}</td>
                <td className="px-2 py-2 text-right font-mono text-slate-300">
                  {r.nrr > 0 ? `+${r.nrr.toFixed(3)}` : r.nrr.toFixed(3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** STAT-006/007 — orange-cap / purple-cap style leader tables, top 5 each. */
export function StatsLeaders({ leaderboard }: { leaderboard: Leaderboard | null }) {
  if (!leaderboard || (leaderboard.batting.length === 0 && leaderboard.bowling.length === 0)) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">{t("tournament.statsLeaders")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <LeaderCard
          title="Most runs"
          rows={leaderboard.batting.slice(0, 5).map((r) => ({
            key: r.playerId,
            name: r.name,
            sub: `${r.team} · avg ${r.average} · SR ${r.strikeRate}`,
            stat: `${r.runs}`,
          }))}
        />
        <LeaderCard
          title="Most wickets"
          rows={leaderboard.bowling.slice(0, 5).map((r) => ({
            key: r.playerId,
            name: r.name,
            sub: `${r.team} · econ ${r.economy}${r.best ? ` · best ${r.best}` : ""}`,
            stat: `${r.wickets}`,
          }))}
        />
      </div>
    </section>
  );
}

function LeaderCard({ title, rows }: { title: string; rows: { key: string; name: string; sub: string; stat: string }[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-400/80">{title}</h3>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <Link href={`/p/${r.key}`} className="text-sm font-medium text-slate-100 hover:text-amber-300">
                <span className="mr-1.5 text-xs text-slate-500">{i + 1}.</span>
                {r.name}
              </Link>
              <p className="truncate text-xs text-slate-500">{r.sub}</p>
            </div>
            <span className="shrink-0 font-mono text-base font-bold text-slate-100">{r.stat}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
