import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { api, ApiNotFound } from "../../lib/api";
import { t } from "../../lib/strings";

/** PUBLIC-008 — player profile (public whitelist fields only). */

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const p = await api.player(id);
    return { title: `${p.name} — Apna11`, openGraph: { title: p.name } };
  } catch {
    return { title: "Player — Apna11" };
  }
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let p, career;
  try {
    [p, career] = await Promise.all([
      api.player(id),
      api.playerStats(id).catch(() => null),
    ]);
  } catch (e) {
    if (e instanceof ApiNotFound) notFound();
    throw e;
  }
  const fields: [string, string | null][] = [
    [t("player.village"), p.village],
    [t("player.batting"), p.battingStyle],
    [t("player.bowling"), p.bowlingStyle],
    [t("player.category"), p.category],
  ];
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        {p.photoUrl ? (
          <img src={p.photoUrl} alt={p.name} className="h-16 w-16 rounded-full border border-slate-700 object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-xl font-bold text-slate-400">
            {p.name.charAt(0)}
          </div>
        )}
        <h1 className="text-2xl font-bold text-slate-100">{p.name}</h1>
      </header>
      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:grid-cols-4">
        {fields
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
              <dd className="mt-0.5 text-sm capitalize text-slate-200">{v}</dd>
            </div>
          ))}
      </dl>
      {career && career.matches > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">{t("player.career")}</h2>
          <dl className="grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:grid-cols-6">
            {(
              [
                [t("player.matches"), career.matches],
                [t("player.innings"), career.innings],
                [t("player.runs"), career.runs],
                [t("player.average"), career.average],
                [t("player.strikeRate"), career.strikeRate],
                [t("player.wickets"), career.wickets],
                [t("player.economy"), career.economy],
                [t("player.catches"), career.catches],
              ] as [string, number | null][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-100">{v ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
