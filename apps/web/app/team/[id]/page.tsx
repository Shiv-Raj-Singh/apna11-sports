import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiNotFound } from "../../lib/api";

/** PUBLIC-008 — team page: squad with jersey numbers. */

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const t = await api.team(id);
    return { title: `${t.name} — Apna11`, openGraph: { title: t.name } };
  } catch {
    return { title: "Team — Apna11" };
  }
}

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let team;
  try {
    team = await api.team(id);
  } catch (e) {
    if (e instanceof ApiNotFound) notFound();
    throw e;
  }
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-100">{team.name}</h1>
        <p className="mt-1 text-sm text-slate-400">{[team.code, team.village].filter(Boolean).join(" · ")}</p>
      </header>
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Squad ({team.squad.length})
        </h2>
        <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/50">
          {team.squad.map((p) => (
            <li key={p.playerId}>
              <Link href={`/p/${p.playerId}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-800/50">
                <span className="text-sm font-medium text-slate-100">{p.name}</span>
                <span className="text-xs text-slate-400">
                  {p.jerseyNo != null ? `#${p.jerseyNo}` : ""}
                  {p.category ? ` · ${p.category}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
