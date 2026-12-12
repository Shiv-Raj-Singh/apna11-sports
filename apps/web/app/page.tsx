import Link from "next/link";
import { api } from "./lib/api";
import { isDone, isLive } from "./lib/format";
import type { PublicMatch, Tournament } from "./lib/types";
import { MatchRow } from "./components/MatchRow";
import { t as tr } from "./lib/strings";

/** PUBLIC-001 — live → upcoming → results, grouped by tournament. */

interface TournamentSection {
  tournament: Tournament;
  sources: Record<string, string>;
  live: PublicMatch[];
  upcoming: PublicMatch[];
  results: PublicMatch[];
}

/** "W:<matchId>" slot refs resolve to "Winner of Semi Final 1" etc. */
function sourceMap(fixtures: PublicMatch[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const m of fixtures) if (m.stageLabel) map[m.id] = m.stageLabel;
  return map;
}

async function loadSections(): Promise<TournamentSection[]> {
  const tournaments = await api.tournaments();
  const sections = await Promise.all(
    tournaments.map(async (t) => {
      let fixtures: PublicMatch[] = [];
      try {
        fixtures = await api.fixtures(t.id);
      } catch {
        /* unpublished tournament — nothing to show yet */
      }
      return {
        tournament: t,
        sources: sourceMap(fixtures),
        live: fixtures.filter(isLive),
        upcoming: fixtures.filter((m) => m.status === "scheduled"),
        results: fixtures.filter(isDone).reverse(),
      };
    }),
  );
  // tournaments with any fixtures first; empties after
  return sections.sort((a, b) => b.live.length + b.upcoming.length + b.results.length
    - (a.live.length + a.upcoming.length + a.results.length));
}

export default async function HomePage() {
  const sections = await loadSections();
  const anyLive = sections.some((s) => s.live.length > 0);
  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-bold text-slate-100">
          {anyLive ? tr("home.liveHeading") : tr("home.heading")}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {tr("home.sub")}
        </p>
      </section>
      {sections.map(({ tournament: t, sources, live, upcoming, results }) => (
        <section key={t.id} className="space-y-3">
          <Link
            href={`/t/${t.id}`}
            className="text-lg font-semibold text-slate-100 hover:text-amber-400"
          >
            {t.name}
            {t.season ? ` · ${t.season}` : ""}
          </Link>
          <div className="space-y-2">
            {live.map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
            {upcoming.map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
            {results.slice(0, 5).map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
            {live.length + upcoming.length + results.length === 0 && (
              <p className="text-sm text-slate-500">{tr("home.noFixtures")}</p>
            )}
          </div>
          {results.length > 5 && (
            <Link href={`/t/${t.id}`} className="text-xs text-slate-400 hover:text-slate-200">
              {tr("home.allResults")} ({results.length}) →
            </Link>
          )}
        </section>
      ))}
      {sections.length === 0 && (
        <p className="text-sm text-slate-400">{tr("home.empty")}</p>
      )}
    </div>
  );
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Apna11 Sports — Live village cricket" };
