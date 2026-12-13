import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiNotFound } from "../../lib/api";
import { MediaGallery } from "../../components/MediaGallery";
import type { Leaderboard, PublicMatch, StandingRow } from "../../lib/types";
import { MatchRow } from "../../components/MatchRow";
import { PointsTable, StatsLeaders } from "../../components/TournamentStats";
import { ManageLink } from "./ManageLink";
import { RegisterButton } from "./RegisterButton";
import { t as tr } from "../../lib/strings";

/** PUBLIC-004/005/007 — fixtures grouped by stage, points table, leaders, teams, announcements. */

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const t = await api.tournament(id);
    return {
      title: `${t.name} — Apna11`,
      description: t.description ?? "Fixtures, results and teams",
      openGraph: { title: t.name },
    };
  } catch {
    return { title: "Tournament — Apna11" };
  }
}

function groupByStage(fixtures: PublicMatch[]): Map<string, PublicMatch[]> {
  const groups = new Map<string, PublicMatch[]>();
  for (const m of fixtures) {
    const key = m.stageLabel ?? m.stage;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return groups;
}

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let t, fixtures, teams, standings, leaderboard, media;
  try {
    [t, fixtures, teams, standings, leaderboard, media] = await Promise.all([
      api.tournament(id),
      api.fixtures(id).catch(() => [] as PublicMatch[]),
      api.tournamentTeams(id).catch(() => []),
      api.standings(id).catch(() => [] as StandingRow[]),
      api.leaderboard(id).catch(() => null as Leaderboard | null),
      api.media(id).catch(() => []),
    ]);
  } catch (e) {
    if (e instanceof ApiNotFound) notFound();
    throw e;
  }

  const sources: Record<string, string> = {};
  for (const m of fixtures) if (m.stageLabel) sources[m.id] = m.stageLabel;

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-2xl font-bold text-slate-100">
          {t.name}
          {t.season ? <span className="ml-2 text-lg font-normal text-slate-400">· {t.season}</span> : null}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {[t.village, t.startDate && `${t.startDate} → ${t.endDate}`].filter(Boolean).join(" · ")}
        </p>
        {t.description && <p className="mt-3 text-sm text-slate-300">{t.description}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {(!t.playerRegOpenAt || new Date(t.playerRegOpenAt) <= new Date()) &&
            (!t.playerRegCloseAt || new Date(t.playerRegCloseAt) > new Date()) && (
            <RegisterButton tournamentId={t.id} />
          )}
          <ManageLink tournamentId={t.id} />
        </div>
      </header>

      <MediaGallery media={media} />

      <PointsTable rows={standings} />

      <StatsLeaders leaderboard={leaderboard} />

      {t.announcements && t.announcements.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{tr("tournament.announcements")}</h2>
          {t.announcements.map((a) => (
            <div key={a.id} className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-3">
              <p className="text-sm font-medium text-amber-200">{a.title}</p>
              <p className="mt-0.5 text-sm text-slate-300">{a.body}</p>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{tr("tournament.fixtures")}</h2>
        {fixtures.length === 0 && <p className="text-sm text-slate-500">{tr("home.noFixtures")}</p>}
        {[...groupByStage(fixtures)].map(([stage, ms]) => (
          <div key={stage}>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{stage}</h3>
            <div className="space-y-2">
              {ms.map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
            </div>
          </div>
        ))}
      </section>

      {teams.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">{tr("tournament.teams")}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {teams.map((team) => (
              <Link
                key={team.id}
                href={`/team/${team.id}`}
                className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 transition hover:bg-slate-800/60"
              >
                <p className="font-medium text-slate-100">{team.name}</p>
                <p className="mt-0.5 text-xs text-slate-400">{team.village ?? team.code}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
